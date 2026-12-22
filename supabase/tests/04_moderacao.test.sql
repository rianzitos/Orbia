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

select plan(25);

select tests.login('caio');
insert into comments (id, post_id, body) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Comentário ofensivo');

-- Denunciar ---------------------------------------------------------------------------
select tests.login('ana');
insert into reports (target_type, target_id, reason) values ('comment', 'b0000000-0000-0000-0000-000000000001', 'harassment');
select tests.login('caio');
insert into reports (target_type, target_id, reason, details) values ('post', 'a0000000-0000-0000-0000-000000000001', 'spam', 'propaganda');
select throws_ok($$ insert into reports (target_type, target_id, reason)
  values ('post', 'a0000000-0000-0000-0000-000000000001', 'other') $$, '23505', null, 'uma denúncia por pessoa e conteúdo');
select throws_ok($$ insert into reports (target_type, target_id, reason)
  values ('post', gen_random_uuid(), 'other') $$, 'PT404', null, 'não se denuncia o que não existe');
select is((select community_id from reports limit 1), 'c0000000-0000-0000-0000-000000000001'::uuid, 'a comunidade é descoberta pelo banco');

select tests.login('bia');
select is((select count(*) from reports)::int, 0, 'quem foi denunciado não vê a denúncia');
select is((select count(*) from moderation_queue('c0000000-0000-0000-0000-000000000001'))::int, 0, 'participante não vê a fila');
select throws_ok($$ select moderate_content('comment', 'b0000000-0000-0000-0000-000000000001', 'remove') $$,
  'PT403', null, 'participante não modera');
select throws_ok($$ select set_member_role('c0000000-0000-0000-0000-000000000001', tests.id('bia'), 'moderator') $$,
  'PT403', null, 'ninguém se promove');

-- Moderar --------------------------------------------------------------------------------
select tests.login('ana');
select is((select count(*) from moderation_queue('c0000000-0000-0000-0000-000000000001'))::int, 2, 'responsável vê a fila');
select throws_ok($$ select reporter_id from reports $$, '42501', null, 'mas não vê quem denunciou');
select lives_ok($$ select moderate_content('comment', 'b0000000-0000-0000-0000-000000000001', 'remove', 'ofensa') $$, 'remove o comentário');
select lives_ok($$ select moderate_content('post', 'a0000000-0000-0000-0000-000000000001', 'dismiss_reports') $$, 'descarta a denúncia');
select is((select count(*) from moderation_queue('c0000000-0000-0000-0000-000000000001'))::int, 0, 'a fila esvazia');
select results_eq($$ select action::text, content_snapshot from moderation_actions where target_type = 'comment' $$,
  $$ values ('remove', 'Comentário ofensivo') $$, 'fica registrado, com o texto original');

select tests.visitor();
select is((select body from comments limit 1), '', 'o texto removido não vaza para o público');

select tests.login('caio');
select is((select count(*) from moderation_actions)::int, 0, 'o registro é só da moderação');

select tests.login('ana');
select moderate_content('comment', 'b0000000-0000-0000-0000-000000000001', 'restore');
select is((select body from comments limit 1), 'Comentário ofensivo', 'restaurar devolve o texto');

-- Publicação removida ------------------------------------------------------------------------
select moderate_content('post', 'a0000000-0000-0000-0000-000000000001', 'remove', 'fora das regras');
select is((select post_count from communities where slug = 'teste'), 0, 'a contagem da comunidade acompanha');
select tests.visitor();
select is((select count(*) from posts)::int, 0, 'some para o público');
select is((select count(*) from comments)::int, 0, 'e leva a conversa junto');
select tests.login('bia');
select is((select count(*) from posts)::int, 1, 'quem publicou ainda enxerga');
update posts set title = 'Voltei' where id = 'a0000000-0000-0000-0000-000000000001';
select is((select title from posts limit 1), 'Post da Bia', 'mas não edita');

select tests.login('ana');
select moderate_content('post', 'a0000000-0000-0000-0000-000000000001', 'restore');
select moderate_content('post', 'a0000000-0000-0000-0000-000000000001', 'restore');
select is(
  (select count(*) from moderation_actions where action = 'restore' and target_type = 'post')::int,
  1, 'restaurar duas vezes registra uma só'
);

-- Papéis -----------------------------------------------------------------------------------------
select tests.login('ana');
select lives_ok($$ select set_member_role('c0000000-0000-0000-0000-000000000001', tests.id('bia'), 'moderator') $$, 'responsável promove');
select tests.login('bia');
select is((select count(*) from moderation_actions)::int, 6, 'moderadora passa a ver o registro');
select throws_ok($$ select set_member_role('c0000000-0000-0000-0000-000000000001', tests.id('ana'), 'member') $$,
  'PT403', null, 'moderadora não rebaixa a responsável');

select * from finish();
rollback;
