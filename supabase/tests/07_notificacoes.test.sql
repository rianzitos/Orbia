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

-- Cenário: ana publicou; bia e caio conversam no post dela.
select tests.person('ana'), tests.person('bia'), tests.person('caio');
select tests.login('ana');
insert into communities (id, slug, name, description)
values ('c0000000-0000-0000-0000-000000000001', 'teste', 'Teste', 'Comunidade usada nos testes');
insert into posts (id, community_id, type, title, body)
values ('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'text', 'Post da Ana', 'Corpo');
reset role;

-- Dentro de uma transação now() não anda, então cada acontecimento ganha a própria hora.
create function tests.comment(p_who text, p_id int, p_parent int, p_minute int) returns void language plpgsql as $$
begin
  perform tests.login(p_who);
  insert into comments (id, post_id, parent_comment_id, body)
  values (('b0000000-0000-0000-0000-00000000000' || p_id)::uuid, 'a0000000-0000-0000-0000-000000000001',
          ('b0000000-0000-0000-0000-00000000000' || p_parent)::uuid, 'Comentário ' || p_id);
  reset role;
  update comments set created_at = now() - interval '1 hour' + p_minute * interval '1 minute'
  where id = ('b0000000-0000-0000-0000-00000000000' || p_id)::uuid;
end $$;

-- O que alguém vê, numa linha: "tipo do comentário de fulano".
create function tests.seen_by(p_who text) returns text language plpgsql as $$
declare found_rows text;
begin
  perform tests.login(p_who);
  select string_agg(kind || coalesce(' ' || right(comment_id::text, 1) || ' de ' || actor_username, ' ' || vote_count)
                    || case when is_new then '' else ' (vista)' end, ', ' order by happened_at)
    into found_rows from my_notifications();
  reset role;
  return found_rows;
end $$;

create function tests.unread(p_who text) returns integer language plpgsql as $$
declare total integer;
begin
  perform tests.login(p_who);
  total := unread_notifications();
  reset role;
  return total;
end $$;

select plan(17);

-- Comentários e respostas
select tests.comment('bia', 1, null, 1);
select tests.comment('caio', 2, 1, 2);
select tests.comment('ana', 3, null, 3);
select is(tests.seen_by('ana'), 'comment 1 de bia', 'quem publicou sabe do comentário, e não da conversa dos outros nem da própria');
select is(tests.seen_by('bia'), 'reply 2 de caio', 'quem comentou sabe da resposta');
select is(tests.seen_by('caio'), null, 'quem não recebeu nada não vê nada');

-- Terceiro nível: a resposta fica ao lado, mas avisa a pessoa certa
select tests.comment('bia', 4, 2, 4);
select tests.comment('caio', 5, 4, 5);
select is((select parent_comment_id from comments where id = 'b0000000-0000-0000-0000-000000000005'),
  'b0000000-0000-0000-0000-000000000002', 'no último nível a resposta é pendurada ao lado');
select is(tests.seen_by('bia'), 'reply 2 de caio, reply 5 de caio', 'e mesmo assim avisa quem foi respondido');
select is(tests.seen_by('caio'), 'reply 4 de bia', 'e só essa pessoa');

-- Votos: agrupados, sem nome, e só os a favor
select tests.login('bia');
select cast_vote('a0000000-0000-0000-0000-000000000001', 1);
select tests.login('ana');
select cast_vote('a0000000-0000-0000-0000-000000000001', 1);
select tests.login('caio');
select cast_vote('a0000000-0000-0000-0000-000000000001', -1);
reset role;
select is(tests.seen_by('ana'), 'comment 1 de bia, votes 1', 'só o voto a favor de outra pessoa conta');
select tests.login('caio');
select cast_vote('a0000000-0000-0000-0000-000000000001', 1);
select tests.login('ana');
select is((select count(*) || ' ' || max(vote_count) from my_notifications() where kind = 'votes'), '1 2',
  'dois votos viram uma notificação só');
select is((select count(*) from my_notifications() where kind = 'votes' and coalesce(actor_username, actor_name, actor_avatar_path, excerpt, comment_id::text) is not null), 0::bigint,
  'e ela não diz quem votou');
reset role;

-- Ver
select is(tests.unread('ana'), 2, 'o sininho conta o comentário e o grupo de votos');
select tests.login('ana');
select see_notifications(now() - interval '30 minutes');
reset role;
select is(tests.seen_by('ana'), 'comment 1 de bia (vista), votes 2', 'só fica vista a que apareceu na tela');
select tests.login('ana');
select see_notifications('infinity');
select see_notifications(now() - interval '1 day');
reset role;
select is(tests.unread('ana'), 0, 'uma tela antiga não desfaz o que já foi visto');
select is((select seen_at from private.notification_visits where person_id = tests.id('ana')), now(),
  'e ninguém marca como visto o que ainda vai acontecer');

-- O que sai do ar deixa de avisar
update comments set removed_at = now(), body = '' where id = 'b0000000-0000-0000-0000-000000000002';
select is(tests.seen_by('bia'), 'reply 5 de caio', 'comentário removido deixa de avisar');
update posts set removed_at = now() where id = 'a0000000-0000-0000-0000-000000000001';
select is(tests.seen_by('bia'), null, 'publicação removida também');

-- Quem pode
select tests.login('ana');
select throws_ok('select * from private.notification_visits', '42501', null, 'ninguém lê quando os outros olharam');
select tests.visitor();
select throws_ok('select * from my_notifications()', '42501', null, 'visitante não tem notificações');

select * from finish();
rollback;
