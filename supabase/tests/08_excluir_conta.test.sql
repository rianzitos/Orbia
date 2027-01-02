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

create function tests.login_with_password(name text, minutes_ago int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', tests.id(name), 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', 'password',
      'timestamp', extract(epoch from now())::bigint - minutes_ago * 60)))::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function tests.post(n int) returns uuid language sql immutable as $$ select ('a0000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function tests.reply(n int) returns uuid language sql immutable as $$ select ('b0000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function tests.community(n int) returns uuid language sql immutable as $$ select ('c0000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function tests.list(n int, p_community int, p_origin uuid default null) returns uuid language sql as $$
  select public.save_tier_list(tests.post(n), tests.community(p_community), 'Pães', '',
    '[{"label": "S", "items": [{"label": "Francês"}]}, {"label": "A", "items": []}]', '[]', p_origin)
$$;

-- Cenário: ana é responsável por quatro comunidades. Na 1, bia entrou antes, mas caio modera.
-- Na 2 só há bia. Nas 3 e 4, ninguém além de ana; a 3 tem publicação e a 4 não.
select tests.person('ana'), tests.person('bia'), tests.person('caio'), tests.person('dora');
select tests.login('ana');
insert into communities (id, slug, name, description)
select tests.community(n), 'teste-' || n, 'Teste ' || n, 'Comunidade usada nos testes' from generate_series(1, 4) n;
select tests.login('bia');
insert into community_members (community_id) values (tests.community(1)), (tests.community(2));
select tests.login('caio');
insert into community_members (community_id) values (tests.community(1));
reset role;
update community_members set joined_at = now() - interval '2 days' where user_id = tests.id('bia');
update community_members set role = 'moderator' where user_id = tests.id('caio');

-- ana publicou 1 (com conversa), 2 (sem), 3 (tier list com conversa) e 4; bia publicou 5.
select tests.login('ana');
insert into posts (id, community_id, type, title, body) values
  (tests.post(1), tests.community(1), 'text', 'Com conversa', 'Meu texto'),
  (tests.post(2), tests.community(1), 'text', 'Sem conversa', 'Meu texto'),
  (tests.post(4), tests.community(3), 'text', 'Sozinha', 'Meu texto'),
  (tests.post(7), tests.community(1), 'text', 'Removida', 'Meu texto');
select tests.list(3, 1);
select tests.login('bia');
insert into posts (id, community_id, type, title, body)
values (tests.post(5), tests.community(1), 'text', 'Post da Bia', 'Texto da Bia');
select tests.list(6, 1, tests.post(3)); -- uma versão da tier list da ana
insert into comments (id, post_id, parent_comment_id, body) values
  (tests.reply(1), tests.post(1), null, 'Bia na ana'),
  (tests.reply(2), tests.post(3), null, 'Bia na tier list'),
  (tests.reply(8), tests.post(7), null, 'Bia na removida');
select tests.login('ana');
insert into comments (id, post_id, parent_comment_id, body) values
  (tests.reply(3), tests.post(5), null, 'Ana com resposta da bia');
insert into comments (id, post_id, parent_comment_id, body) values
  (tests.reply(4), tests.post(5), tests.reply(3), 'Ana responde a si mesma'),
  (tests.reply(5), tests.post(2), null, 'Ana no próprio post');
insert into comments (id, post_id, parent_comment_id, body) values
  (tests.reply(6), tests.post(5), tests.reply(4), 'Ana de novo');
select tests.login('bia');
insert into comments (id, post_id, parent_comment_id, body)
values (tests.reply(7), tests.post(5), tests.reply(3), 'Bia responde');
select tests.login('ana');
select cast_vote(tests.post(5), 1);
insert into reports (target_type, target_id, reason) values ('post', tests.post(5), 'spam');
select tests.login('bia');
insert into reports (target_type, target_id, reason) values ('post', tests.post(1), 'spam');
select tests.login('caio');
select moderate_content('comment', tests.reply(6), 'remove');
select moderate_content('post', tests.post(7), 'remove');
reset role;
insert into auth.audit_log_entries (id, payload)
select gen_random_uuid(), json_build_object('actor_id', tests.id(name), 'actor_username', name || '@teste.dev')
from unnest(array['ana', 'bia']) name;
create table tests.ids as select username, id from public.profiles;
grant select on tests.ids to authenticated;

select plan(36);

-- Quem pode
select tests.visitor();
select throws_ok('select delete_account(false)', '42501', null, 'visitante não exclui nada');
select tests.login('ana');
select throws_ok('select delete_account(false)', 'PT403', null, 'sem senha recente, não exclui');
select tests.login_with_password('ana', 11);
select throws_ok('select delete_account(false)', 'PT403', null, 'nem com a senha digitada há 11 minutos');
select results_eq('select community_name, heir_name from my_succession()',
  $$values ('Teste 1', 'Caio'), ('Teste 2', 'Bia'), ('Teste 3', null), ('Teste 4', null)$$,
  'a pessoa vê antes quem fica com cada comunidade');

-- Deixar no ar, sem o nome
savepoint antes;
select tests.login_with_password('ana', 1);
select delete_account(false);
reset role;
select is((select count(*) from auth.users where email = 'ana@teste.dev'), 0::bigint, 'o acesso some');
select is((select count(*) from profiles where username = 'ana'), 0::bigint, 'o perfil some');
select is((select string_agg(payload ->> 'actor_username', ',') from auth.audit_log_entries where payload ->> 'actor_username' like '%@teste.dev'
  and payload ->> 'actor_id' in (select id::text from tests.ids)), 'bia@teste.dev', 'o e-mail sai do registro de acessos, e só o dela');
select is((select up_count from posts where id = tests.post(5)), 0, 'o voto sai da soma');
select is((select count(*) from reports where target_id = tests.post(5) and status = 'open'), 1::bigint,
  'a denúncia que ela fez continua na fila');
select tests.visitor();
select results_eq($$select title, body, author_name, author_username from feed_posts where id = tests.post(1)$$,
  $$values ('Com conversa', 'Meu texto', 'Usuário excluído', null::text)$$, 'a publicação continua, sem autor');
select is((select body from comments where id = tests.reply(3) and author_id is null), 'Ana com resposta da bia', 'e o comentário também');
select is((select origin from feed_posts where id = tests.post(6)),
  jsonb_build_object('id', tests.post(3), 'author_name', 'Usuário excluído'), 'a versão ainda aponta para a original');
select is((select count(*) from search_posts('conversa')), 2::bigint, 'a busca acha publicação sem autor');

-- Sem autor não quer dizer de todo mundo
select tests.login('bia');
select throws_ok($$select tests.list(3, 1)$$, 'PT403', null, 'ninguém edita a tier list de quem saiu');
update posts set title = 'Invadida' where id = tests.post(1);
delete from posts where id = tests.post(1);
select is((select title from posts where id = tests.post(1)), 'Com conversa', 'nem edita ou apaga a publicação');
select throws_ok($$select delete_comment(tests.reply(3))$$, 'PT403', null, 'nem apaga o comentário');

-- Comunidades
reset role;
select results_eq($$select c.slug, p.username from communities c left join community_members m on m.community_id = c.id and m.role = 'owner'
  left join profiles p on p.id = m.user_id order by c.slug$$,
  $$values ('teste-1', 'caio'), ('teste-2', 'bia'), ('teste-3', null)$$,
  'quem modera herda antes de quem é mais antigo; a vazia some e a que tem publicação fica');
select tests.login('caio');
select is((select string_agg(kind || ' ' || community_slug, ',') from my_notifications()), 'owner teste-1', 'quem herda é avisado');
select is((select report_count from moderation_queue(tests.community(1)) where target_id = tests.post(1)), 1::bigint,
  'a fila mostra denúncia de publicação sem autor');
select tests.login('dora');
insert into community_members (community_id) values (tests.community(3));
select is((select role::text from community_members where community_id = tests.community(3)), 'owner', 'a primeira pessoa a entrar assume a que ficou sem ninguém');
select is((select string_agg(kind || ' ' || community_slug, ',') from my_notifications()), 'owner teste-3', 'e também é avisada');
insert into community_members (community_id) values (tests.community(1));
select is((select role::text from community_members where community_id = tests.community(1) and user_id = tests.id('dora')), 'member', 'com responsável, quem entra só participa');

-- Apagar tudo
reset role;
rollback to antes;
select tests.login_with_password('ana', 1);
select delete_account(true);
reset role;
select is((select string_agg(right(id::text, 1), '' order by id) from posts), '13567', 'some o que não tinha conversa de outras pessoas');
select results_eq($$select title, body, type::text, deleted_at is not null from posts where id in (tests.post(1), tests.post(3))$$,
  $$values ('Publicação excluída', '', 'text', true), ('Publicação excluída', '', 'text', true)$$, 'onde havia conversa, fica só o aviso');
select results_eq($$select title, body, removed_at is not null from posts where id = tests.post(7)$$,
  $$values ('Publicação excluída', '', true)$$, 'a que a moderação removeu continua removida, com a conversa guardada');
select is((select count(*) from tier_items where post_id = tests.post(3)), 0::bigint, 'os itens da tier list somem');
select is((select count(*) from tier_items where post_id = tests.post(6)), 1::bigint, 'os da versão de outra pessoa, não');
select is((select origin_id from posts where id = tests.post(6)), null, 'e ela deixa de apontar para um aviso');
select is((select string_agg(right(id::text, 1), '' order by id) from comments), '12378', 'some até a resposta que ela deu a si mesma');
select results_eq($$select body, deleted_at is not null from comments where id = tests.reply(3)$$, $$values ('', true)$$, 'com resposta de outra pessoa, vira "apagado"');
select is((select string_agg(body, ', ' order by id) from comments where author_id = tests.id('bia')), 'Bia na ana, Bia na tier list, Bia responde, Bia na removida', 'nada do que as outras escreveram se perde');
select is((select count(*) from moderation_actions where content_snapshot is not null), 0::bigint, 'a cópia da moderação também sai');
select is((select status::text from reports where target_id = tests.post(1)), 'resolved', 'não sobra denúncia de texto que não existe');
select is((select string_agg(slug, ',' order by slug) from communities), 'teste-1,teste-2', 'comunidade sem ninguém e sem publicação some');
select is((select count(*) from search_posts('excluída')), 0::bigint, 'o aviso não aparece na busca');
select is((select post_count from communities where id = tests.community(1)), (select count(*)::int from posts where community_id = tests.community(1) and removed_at is null), 'a contagem da comunidade continua certa');

select * from finish();
rollback;
