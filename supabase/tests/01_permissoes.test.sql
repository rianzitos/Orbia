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

select plan(21);

-- Cadastro ---------------------------------------------------------------------
reset role;
select is((select display_name from profiles where username = 'ana'), 'Ana', 'conta nova ganha perfil');
insert into auth.users (id, email, raw_user_meta_data) values
  ('d0000000-0000-0000-0000-00000000000d', 'x@teste.dev', '{"username":"ana"}');
select matches((select username from profiles where id = 'd0000000-0000-0000-0000-00000000000d'),
  '^orbita_', 'nome repetido não quebra o cadastro: recebe um provisório');

-- Visitante ----------------------------------------------------------------------
select tests.visitor();
select results_eq($$ select title, my_vote::int, in_my_orbit from feed_posts $$,
  $$ values ('Post da Bia', 0, false) $$, 'visitante lê o feed inteiro');
select throws_ok($$ insert into posts (community_id, type, title, body)
  values ('c0000000-0000-0000-0000-000000000001', 'text', 'Oi', 'oi') $$, '42501', null, 'visitante não publica');
select is((select count(*) from votes)::int, 0, 'visitante não enxerga nenhum voto');
select throws_ok($$ select * from reports $$, '42501', null, 'visitante não lê denúncias');

-- Autoria --------------------------------------------------------------------------
select tests.login('caio');
select throws_ok($$ insert into posts (community_id, type, title, body, author_id)
  values ('c0000000-0000-0000-0000-000000000001', 'text', 'Falso', 'x', tests.id('ana')) $$,
  '42501', null, 'ninguém escolhe o author_id');
select throws_ok($$ insert into posts (community_id, type, title, body)
  values ('c0000000-0000-0000-0000-000000000001', 'text', 'De fora', 'x') $$,
  '42501', null, 'quem não participa não publica');

update posts set title = 'Invadido' where id = 'a0000000-0000-0000-0000-000000000001';
select is((select title from posts where id = 'a0000000-0000-0000-0000-000000000001'), 'Post da Bia',
  'editar publicação alheia não tem efeito');
delete from posts where id = 'a0000000-0000-0000-0000-000000000001';
select is((select count(*) from posts)::int, 1, 'apagar publicação alheia não tem efeito');
update profiles set bio = 'hack' where username = 'ana';
select is((select bio from profiles where username = 'ana'), '', 'editar perfil alheio não tem efeito');

-- Quem publicou --------------------------------------------------------------------------
select tests.login('bia');
select throws_ok($$ update posts set up_count = 999 $$, '42501', null, 'pontuação não é editável nem por quem publicou');
select throws_ok($$ update posts set removed_at = null $$, '42501', null, 'remoção não é editável por quem publicou');
update posts set title = 'Título novo' where id = 'a0000000-0000-0000-0000-000000000001';
select isnt((select updated_at from posts where id = 'a0000000-0000-0000-0000-000000000001'), null,
  'edição própria funciona e marca a data');
select throws_ok($$ insert into posts (community_id, type, title, image_path)
  values ('c0000000-0000-0000-0000-000000000001', 'image', 'Foto', tests.id('ana') || '/foto.webp') $$,
  '42501', null, 'não dá para publicar com imagem da pasta de outra pessoa');
select throws_ok($$ insert into posts (community_id, type, title, body)
  values ('c0000000-0000-0000-0000-000000000001', 'text', 'Sem corpo', '   ') $$,
  '23514', null, 'publicação de texto exige texto');

-- Comunidades --------------------------------------------------------------------------------
update communities set description = 'Descrição trocada' where slug = 'teste';
select is((select description from communities where slug = 'teste'), 'Comunidade usada nos testes',
  'participante comum não edita a comunidade');
select throws_ok($$ insert into community_members (community_id, role)
  values ('c0000000-0000-0000-0000-000000000001', 'owner') $$, '42501', null, 'ninguém entra já como responsável');
select throws_ok($$ insert into communities (slug, name, description) values ('teste', 'Outra', 'Mesmo endereço') $$,
  '23505', null, 'endereço de comunidade é único');

select tests.login('ana');
delete from community_members where user_id = tests.id('ana');
select is((select member_count from communities where slug = 'teste'), 2, 'responsável não abandona a comunidade');
update communities set rules = 'Seja gentil' where slug = 'teste';
select is((select rules from communities where slug = 'teste'), 'Seja gentil', 'responsável edita a comunidade');

select * from finish();
rollback;
