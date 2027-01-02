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

select plan(12);

-- Arquivos --------------------------------------------------------------------------------
select tests.login('bia');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('post-images', tests.id('bia') || '/a.webp') $$,
  'envia para a própria pasta');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('post-images', tests.id('ana') || '/a.webp') $$,
  '42501', null, 'não envia para a pasta de outra pessoa');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('post-images', 'solta.webp') $$,
  '42501', null, 'não envia fora de uma pasta');

select tests.login('caio');
select is((select count(*) from storage.objects)::int, 0, 'não lista nem alcança arquivos alheios');

reset role;
select results_eq($$ select id, file_size_limit, 'image/svg+xml' = any(allowed_mime_types) from storage.buckets order by id $$,
  $$ values ('avatars', 1048576::bigint, false), ('community-images', 2097152::bigint, false),
            ('post-images', 5242880::bigint, false) $$,
  'buckets limitam tamanho e recusam SVG (que pode carregar script)');

-- Limite de frequência ------------------------------------------------------------------------
select tests.login('bia');
select lives_ok($$ insert into posts (community_id, type, title, body)
  select 'c0000000-0000-0000-0000-000000000001', 'text', 'Post ' || n, 'x' from generate_series(1, 9) n $$, 'dez publicações em dez minutos passam');
select throws_ok($$ insert into posts (community_id, type, title, body)
  values ('c0000000-0000-0000-0000-000000000001', 'text', 'Uma a mais', 'x') $$, 'PT429', null, 'a décima primeira é barrada');

-- Busca -------------------------------------------------------------------------------------------
select tests.login('ana');
insert into posts (community_id, type, title, body) values
  ('c0000000-0000-0000-0000-000000000001', 'text', 'Futebol de várzea aos domingos', 'As partidas começam cedo');
select tests.visitor();
select is((select title from search_posts('varzea')), 'Futebol de várzea aos domingos', 'busca ignora acento');
select is((select title from search_posts('partida')), 'Futebol de várzea aos domingos', 'busca entende plural');
select is((select title from search_posts('futeb')), 'Futebol de várzea aos domingos', 'busca por pedaço do título');
select is((select count(*) from search_posts('100%'))::int, 0, 'caracteres especiais não quebram a busca');
select is((select slug from search_communities('usada')), 'teste', 'busca comunidades pela descrição');

select * from finish();
rollback;
