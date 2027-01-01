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

select plan(13);

create function tests.save(p_id uuid, p_origin uuid, p_path text default null) returns uuid language sql as $$
  select public.save_tier_list(p_id, 'c0000000-0000-0000-0000-000000000001', 'Pães', '',
    jsonb_build_array(
      jsonb_build_object('label', 'S', 'items', jsonb_build_array(
        jsonb_build_object('label', 'Francês', 'image_path', p_path))),
      jsonb_build_object('label', 'A', 'items', '[]'::jsonb)),
    '[]', p_origin)
$$;

-- Bia publica a original, com uma imagem num item e outra que não entrou em lugar nenhum.
select tests.login('bia');
insert into storage.objects (bucket_id, name) values
  ('post-images', tests.id('bia') || '/capa.webp'),
  ('post-images', tests.id('bia') || '/capa-sm.webp'),
  ('post-images', tests.id('bia') || '/solta.webp');

select tests.save('e0000000-0000-0000-0000-000000000001', null, tests.id('bia') || '/capa.webp');

-- A versão -----------------------------------------------------------------------------------
select tests.login('ana');
select lives_ok($$ select tests.save('e0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001') $$,
  'publica uma versão da lista de outra pessoa');
select is((select origin from feed_posts where id = 'e0000000-0000-0000-0000-000000000002'),
  '{"id": "e0000000-0000-0000-0000-000000000001", "author_name": "Bia"}'::jsonb, 'o feed diz de onde ela veio');
select is((select origin from feed_posts where id = 'e0000000-0000-0000-0000-000000000001'), null, 'a original não tem origem');

select tests.save('e0000000-0000-0000-0000-000000000002', null);
select isnt((select origin_id from posts where id = 'e0000000-0000-0000-0000-000000000002'), null, 'editar não apaga a origem');

select tests.save('e0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001');
select is((select origin_id from posts where id = 'e0000000-0000-0000-0000-000000000003'), null,
  'publicação de texto não serve de origem');

select throws_ok($$ insert into posts (community_id, type, title, body, origin_id)
  values ('c0000000-0000-0000-0000-000000000001', 'text', 'Forjada', 'x', 'e0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'a origem não entra pela tabela');
select throws_ok($$ select tests.save('e0000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000001', tests.id('bia') || '/capa.webp') $$,
  'PT403', null, 'a versão precisa da própria cópia da imagem');

select tests.visitor();
select throws_ok($$ select tests.save('e0000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'visitante não publica versão');

-- Ler o arquivo, que é o que o Storage exige para copiar -----------------------------------------
select tests.login('caio');
select results_eq($$ select split_part(name, '/', 2) from storage.objects order by 1 $$,
  $$ values ('capa-sm.webp'), ('capa.webp') $$, 'só alcança as imagens que estão numa tier list');
select is_empty($$ update storage.objects set name = name returning name $$, 'não altera arquivo alheio');

-- A original sai do ar ---------------------------------------------------------------------------
reset role;
update posts set removed_at = now() where id = 'e0000000-0000-0000-0000-000000000001';
select tests.login('caio');
select is((select origin from feed_posts where id = 'e0000000-0000-0000-0000-000000000002'), null,
  'original removida pela moderação não é citada');
select is((select count(*) from storage.objects)::int, 0, 'e as imagens dela deixam de ser copiáveis');

select tests.login('bia');
delete from posts where id = 'e0000000-0000-0000-0000-000000000001';
select results_eq($$ select origin_id from posts where id = 'e0000000-0000-0000-0000-000000000002' $$,
  $$ values (null::uuid) $$, 'excluir a original não leva a versão junto');

select * from finish();
rollback;
