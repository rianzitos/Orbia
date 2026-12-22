begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local client_min_messages = warning;

-- Começa do vazio, mesmo com os dados de exemplo carregados. Também volta no rollback.
truncate public.profiles, public.communities cascade;

-- Ferramentas do teste: criar pessoas e "entrar" como elas. O rollback no fim
-- desfaz tudo, inclusive este schema.
create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.person(name text) returns uuid language plpgsql as $$
declare new_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (new_id, name || '@teste.dev', jsonb_build_object('username', name, 'display_name', initcap(name)),
          'authenticated', 'authenticated');
  return new_id;
end $$;

create function tests.id(name text) returns uuid language sql stable security definer
as $$ select id from public.profiles where username = name $$;

create function tests.login(name text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', tests.id(name), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function tests.visitor() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

-- Cenário: ana criou a comunidade, bia participa, caio tem conta mas está fora.
select tests.person('ana'), tests.person('bia'), tests.person('caio');
select tests.login('ana');
insert into communities (id, slug, name, description)
values ('c0000000-0000-0000-0000-000000000001', 'teste', 'Teste', 'Comunidade usada nos testes');
select tests.login('bia');
insert into community_members (community_id) values ('c0000000-0000-0000-0000-000000000001');
insert into posts (id, community_id, type, title, body)
values ('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'text', 'Post da Bia', 'Corpo do post');
reset role;

select plan(14);

create function tests.save(p_title text, p_tiers jsonb, p_pool jsonb default '[]') returns uuid language sql as $$
  select public.save_tier_list('e0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001',
    p_title, 'descrição', p_tiers, p_pool)
$$;

select tests.login('caio');
select throws_ok($$ select tests.save('Pães', '[{"label":"S","items":[{"label":"Francês"}]},{"label":"A","items":[]}]') $$,
  'PT403', null, 'quem não participa não publica tier list');

select tests.login('bia');
select throws_ok($$ insert into posts (community_id, type, title)
  values ('c0000000-0000-0000-0000-000000000001', 'tier_list', 'Vazia') $$, '42501', null, 'tier list não entra pela tabela');
select throws_ok($$ insert into tiers (post_id, label, position)
  values ('a0000000-0000-0000-0000-000000000001', 'S', 0) $$, '42501', null, 'categoria não entra pela tabela');
select throws_ok($$ select tests.save('Pães', '[{"label":"S","items":[{"label":"Francês"}]}]') $$,
  'PT400', null, 'mínimo de duas categorias');
select throws_ok($$ select tests.save('Pães', '[{"label":"S","items":[]},{"label":"A","items":[]}]') $$,
  'PT400', null, 'precisa de ao menos um item classificado');
select throws_ok(format($$ select tests.save('Pães', '[{"label":"S","items":[{"label":"x","image_path":"%s/a.webp"}]},{"label":"A"}]') $$, tests.id('ana')),
  'PT403', null, 'imagem de item também precisa ser própria');

select lives_ok($$ select tests.save('Pães', '[
  {"label":"S","color_key":"signal","items":[{"label":"Francês"},{"label":"Queijo"}]},
  {"label":"A","color_key":"violet","items":[{"label":"Forma"}]}]', '[{"label":"Sírio"}]') $$, 'publica');
select results_eq($$ select t.label, i.label, i.position from tier_items i left join tiers t on t.id = i.tier_id
  order by t.position nulls last, i.position $$,
  $$ values ('S', 'Francês', 0::smallint), ('S', 'Queijo', 1::smallint), ('A', 'Forma', 0::smallint), (null, 'Sírio', 0::smallint) $$,
  'ordem e categorias preservadas');

select lives_ok($$ select tests.save('Pães (revisto)', '[
  {"label":"Top","color_key":"iris","items":[{"label":"Queijo"}]},
  {"label":"Ok","color_key":"steel","items":[{"label":"Francês"}]}]') $$, 'salvar de novo edita');
select is((select count(*) from posts where type = 'tier_list')::int, 1, 'e não duplica');
select is((select count(*) from tier_items)::int, 2, 'itens antigos são trocados');
select is((select tiers -> 0 ->> 'label' from feed_posts where type = 'tier_list'), 'Top', 'o feed traz a prévia');

select tests.login('ana');
select throws_ok($$ select tests.save('Roubada', '[{"label":"S","items":[{"label":"x"}]},{"label":"A"}]') $$,
  'PT403', null, 'tier list alheia não é editável, nem pela moderação');

select tests.visitor();
select is((select count(*) from tiers)::int, 2, 'visitante lê tier lists');

select * from finish();
rollback;
