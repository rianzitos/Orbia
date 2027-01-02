begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local client_min_messages = warning;

-- Começa do vazio, mesmo com os dados de exemplo carregados. Também volta no rollback.
truncate public.profiles, public.communities cascade;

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

-- Cenário: ana criou a comunidade, bia modera, caio participa e davi é dono de outra.
select tests.person('ana'), tests.person('bia'), tests.person('caio'), tests.person('davi');
select tests.login('ana');
insert into communities (id, slug, name, description)
values ('c0000000-0000-0000-0000-000000000001', 'teste', 'Teste', 'Comunidade usada nos testes');
select tests.login('davi');
insert into communities (id, slug, name, description, color)
values ('c0000000-0000-0000-0000-000000000002', 'outra', 'Outra', 'Comunidade de outra pessoa', 'green');
select tests.login('bia');
insert into community_members (community_id) values ('c0000000-0000-0000-0000-000000000001');
select tests.login('caio');
insert into community_members (community_id) values ('c0000000-0000-0000-0000-000000000001');
insert into posts (community_id, type, title, body)
values ('c0000000-0000-0000-0000-000000000001', 'text', 'Post do Caio', 'Corpo do post');
select tests.login('ana');
select set_member_role('c0000000-0000-0000-0000-000000000001', tests.id('bia'), 'moderator');
reset role;

select plan(20);

-- Criar ------------------------------------------------------------------------------------
select is((select color::text from communities where slug = 'outra'), 'green', 'a cor pode vir na criação');
select is((select color::text from communities where slug = 'teste'), null, 'e pode ficar sem escolher');
select tests.login('ana');
select throws_ok($$ insert into communities (slug, name, description, banner_path)
  values ('terceira', 'Terceira', 'Com banner de saída', 'x/y.webp') $$,
  '42501', null, 'o banner não entra na criação');
select throws_ok($$ update communities set color = 'dourado' where slug = 'teste' $$,
  '22P02', null, 'cor fora da lista é recusada');

-- Quem muda ------------------------------------------------------------------------------------
select tests.login('caio');
update communities set color = 'pink' where slug = 'teste';
select is((select color::text from communities where slug = 'teste'), null, 'participante comum não muda a cor');

select tests.login('bia');
update communities set color = 'orange',
  banner_path = 'c0000000-0000-0000-0000-000000000001/banner.webp',
  icon_path = 'c0000000-0000-0000-0000-000000000001/icone.webp'
where slug = 'teste';
select results_eq($$ select color::text, banner_path, icon_path from communities where slug = 'teste' $$,
  $$ values ('orange', 'c0000000-0000-0000-0000-000000000001/banner.webp',
                       'c0000000-0000-0000-0000-000000000001/icone.webp') $$,
  'a moderação muda cor, banner e ícone');

select throws_ok($$ update communities set icon_path = tests.id('caio') || '/foto.webp' where slug = 'teste' $$,
  '23514', null, 'o ícone não sai da pasta de uma pessoa');
select throws_ok($$ update communities set banner_path = 'c0000000-0000-0000-0000-000000000002/banner.webp' where slug = 'teste' $$,
  '23514', null, 'nem o banner da pasta de outra comunidade');
select throws_ok($$ update communities set banner_path = 'c0000000-0000-0000-0000-000000000001/../outra/banner.webp' where slug = 'teste' $$,
  '23514', null, 'nem por um caminho que volta pastas');

-- Arquivos ----------------------------------------------------------------------------------------
select lives_ok($$ insert into storage.objects (bucket_id, name)
  values ('community-images', 'c0000000-0000-0000-0000-000000000001/banner.webp') $$,
  'quem modera envia para a pasta da comunidade');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('community-images', 'c0000000-0000-0000-0000-000000000002/banner.webp') $$,
  '42501', null, 'mas não para a de outra comunidade');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('community-images', tests.id('bia') || '/banner.webp') $$,
  '42501', null, 'nem para uma pasta com o próprio id');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('community-images', 'qualquer/banner.webp') $$,
  '42501', null, 'pasta que não é de comunidade é recusada, sem quebrar a consulta');

select tests.login('caio');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('community-images', 'c0000000-0000-0000-0000-000000000001/meu.webp') $$,
  '42501', null, 'participante comum não envia');
select is((select count(*) from storage.objects where bucket_id = 'community-images')::int, 0,
  'nem lista os arquivos');

-- O Storage apaga pela API e barra um DELETE direto. Aqui interessa só a permissão.
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'community-images';
select tests.login('ana');
select is((select count(*) from storage.objects where bucket_id = 'community-images')::int, 1,
  'participante comum não apaga, e a responsável enxerga o que a moderadora enviou');
delete from storage.objects where bucket_id = 'community-images';
select is((select count(*) from storage.objects where bucket_id = 'community-images')::int, 0,
  'e pode apagar');

-- Quem lê ---------------------------------------------------------------------------------------------
select tests.visitor();
select results_eq($$ select community_color::text, community_icon_path from feed_posts $$,
  $$ values ('orange', 'c0000000-0000-0000-0000-000000000001/icone.webp') $$,
  'o feed traz a cor e o ícone');
select results_eq($$ select community_color::text from search_posts('caio') $$,
  $$ values ('orange') $$, 'a busca também');
select is((select color::text from search_communities('usada')), 'orange', 'e a busca de comunidades');

select * from finish();
rollback;
