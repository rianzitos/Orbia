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

select plan(24);

-- Votos -----------------------------------------------------------------------------
select tests.login('caio');
select results_eq($$ select * from cast_vote('a0000000-0000-0000-0000-000000000001', 1) $$,
  $$ values (1, 0, 1) $$, 'voto positivo conta');
select results_eq($$ select * from cast_vote('a0000000-0000-0000-0000-000000000001', 1) $$,
  $$ values (1, 0, 1) $$, 'repetir o voto não conta de novo');
select results_eq($$ select * from cast_vote('a0000000-0000-0000-0000-000000000001', -1) $$,
  $$ values (0, 1, -1) $$, 'trocar o voto move a contagem');
select throws_ok($$ insert into votes (post_id, value) values ('a0000000-0000-0000-0000-000000000001', 1) $$,
  '23505', null, 'segundo voto direto na tabela é barrado pela chave');
select throws_ok($$ select * from cast_vote('a0000000-0000-0000-0000-000000000001', 50) $$,
  'PT400', null, 'voto só vale 1, -1 ou 0');

select tests.login('ana');
select is((select count(*) from votes)::int, 0, 'o voto de outra pessoa é invisível');
select throws_ok($$ insert into votes (post_id, value, user_id)
  values ('a0000000-0000-0000-0000-000000000001', 1, tests.id('bia')) $$, '42501', null, 'não dá para votar por outra pessoa');

select tests.login('caio');
select results_eq($$ select * from cast_vote('a0000000-0000-0000-0000-000000000001', 0) $$,
  $$ values (0, 0, 0) $$, 'retirar o voto zera');

-- Popularidade ---------------------------------------------------------------------------
reset role;
select ok(private.compute_hot_rank(100, 0, 0, now()) > private.compute_hot_rank(10, 0, 0, now()),
  'mais votos, mais popular');
select ok(private.compute_hot_rank(10, 0, 0, now()) > private.compute_hot_rank(10, 0, 0, now() - interval '1 day'),
  'mesmos votos, a mais nova ganha');
select ok(private.compute_hot_rank(0, 0, 40, now()) > private.compute_hot_rank(0, 0, 0, now()),
  'conversa também conta');
select ok(private.compute_hot_rank(0, 50, 0, now()) < private.compute_hot_rank(0, 0, 0, now()),
  'saldo negativo derruba');

-- Comentários -------------------------------------------------------------------------------
select tests.login('caio');
insert into comments (id, post_id, body) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Primeiro');
select tests.login('bia');
insert into comments (id, post_id, parent_comment_id, body) values
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'Resposta'),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'Resposta da resposta');
insert into comments (id, post_id, parent_comment_id, body) values
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000003', 'Quarto nível');
select is((select depth from comments where id = 'b0000000-0000-0000-0000-000000000003'), 2::smallint, 'resposta da resposta fica no nível 2');
select results_eq($$ select depth, parent_comment_id from comments where id = 'b0000000-0000-0000-0000-000000000004' $$,
  $$ values (2::smallint, 'b0000000-0000-0000-0000-000000000002'::uuid) $$, 'no limite, a resposta fica ao lado');
select is((select comment_count from posts limit 1), 4, 'contador acompanha');

update comments set body = 'Trocado' where id = 'b0000000-0000-0000-0000-000000000001';
select is((select body from comments where id = 'b0000000-0000-0000-0000-000000000001'), 'Primeiro',
  'editar comentário alheio não tem efeito');
select throws_ok($$ select delete_comment('b0000000-0000-0000-0000-000000000001') $$, 'PT403', null,
  'apagar comentário alheio é recusado');
select throws_ok($$ delete from comments $$, '42501', null, 'apagar direto na tabela não é permitido');

select tests.login('caio');
select lives_ok($$ select delete_comment('b0000000-0000-0000-0000-000000000001') $$, 'apaga o próprio');
select results_eq($$ select body, deleted_at is not null from comments where id = 'b0000000-0000-0000-0000-000000000001' $$,
  $$ values ('', true) $$, 'com respostas, sobra só a marca');
select is((select count(*) from comments)::int, 4, 'as respostas continuam lá');
select is((select comment_count from posts limit 1), 3, 'o apagado sai da conta');
select throws_ok($$ insert into comments (post_id, parent_comment_id, body)
  values ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'oi') $$, 'PT400', null,
  'não se responde a comentário apagado');

select tests.visitor();
select throws_ok($$ select cast_vote('a0000000-0000-0000-0000-000000000001', 1) $$, '42501', null, 'visitante não vota');

select * from finish();
rollback;
