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

create function tests.community(n int) returns uuid language sql immutable as $$ select ('c0000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function tests.enter(name text, n int default 1) returns bigint language plpgsql as $$
begin
  perform tests.login(name);
  return (public.enter_voice(tests.community(n)) ->> 'seat')::bigint;
end $$;
create function tests.names(room jsonb) returns text language sql as $$
  select string_agg(p ->> 'username', ',' order by (p ->> 'seat')::bigint) from jsonb_array_elements(room -> 'people') p
$$;
-- O número do lugar de alguém, lido por fora das permissões.
create function tests.seat(name text) returns bigint language sql security definer as $$
  select id from private.voice_seats where person_id = tests.id(name)
$$;

-- Cenário: ana cuida da 1 e da 2. bia modera a 1; caio está na 1 há 4 dias e na 2 também; dora
-- chegou ontem; eva não participa. Mais 7 pessoas antigas, para encher a sala.
select tests.person(name) from unnest(array['ana', 'bia', 'caio', 'dora', 'eva']) name;
select tests.person('gente' || n) from generate_series(1, 7) n;
select tests.login('ana');
insert into communities (id, slug, name, description)
select tests.community(n), 'teste-' || n, 'Teste ' || n, 'Comunidade usada nos testes' from generate_series(1, 2) n;
reset role;
insert into community_members (community_id, user_id, role, joined_at) values
  (tests.community(1), tests.id('bia'), 'moderator', now()),
  (tests.community(1), tests.id('caio'), 'member', now() - interval '4 days'),
  (tests.community(2), tests.id('caio'), 'member', now() - interval '4 days'),
  (tests.community(1), tests.id('dora'), 'member', now() - interval '1 day');
insert into community_members (community_id, user_id, joined_at)
select tests.community(1), tests.id('gente' || n), now() - interval '4 days' from generate_series(1, 7) n;

select plan(46);

-- Quem pode entrar
select tests.visitor();
select throws_ok('select enter_voice(tests.community(1))', '42501', null, 'visitante não entra');
select throws_ok('select voice_room(tests.community(1))', '42501', null, 'nem vê quem está');
select tests.login('eva');
select throws_ok('select enter_voice(tests.community(1))', 'PT403', 'Participe da comunidade para entrar na sala.', 'quem não participa não entra');
select tests.login('dora');
select throws_ok('select enter_voice(tests.community(1))', 'PT403', 'A sala é para quem participa há pelo menos 3 dias.', 'quem chegou ontem espera');
select is(voice_room(tests.community(1)) ->> 'access', 'waiting', 'e fica sabendo disso antes');
select is((voice_room(tests.community(1)) ->> 'opens_at')::timestamptz, now() + interval '2 days', 'com a hora em que passa a poder');
select lives_ok($$select tests.enter('bia')$$, 'quem modera não espera os três dias');
select lives_ok($$select tests.enter('ana')$$, 'nem quem é responsável');
select lives_ok($$select tests.enter('caio')$$, 'quem participa há 4 dias entra');

-- Quem está na sala
select is(tests.names(voice_room(tests.community(1))), 'bia,ana,caio', 'participantes veem quem está, na ordem de chegada');
select tests.login('dora');
select is(tests.names(voice_room(tests.community(1))), 'bia,ana,caio', 'inclusive quem ainda espera');
select tests.login('eva');
select is(voice_room(tests.community(1)) -> 'people', '[]'::jsonb, 'quem não participa vê uma lista vazia');
select throws_ok('select * from private.voice_seats', '42501', null, 'e ninguém lê a tabela direto');

-- Sinais
select tests.login('caio');
select lives_ok($$select send_voice_signal(tests.seat('caio'), tests.seat('ana'), '{"type": "offer", "sdp": "1"}')$$, 'caio liga para ana');
select send_voice_signal(tests.seat('caio'), tests.seat('ana'), '{"type": "offer", "sdp": "2"}');
select throws_ok($$select send_voice_signal(tests.seat('caio'), tests.seat('ana'), '{"type": "grito"}')$$, 'PT400', null, 'só existem dois tipos de sinal');
select throws_ok($$select send_voice_signal(tests.seat('caio'), tests.seat('ana'), jsonb_build_object('type', 'offer', 'sdp', repeat('x', 20001)))$$, '23514', null, 'sinal gigante não passa');
select send_voice_signal(tests.seat('bia'), tests.seat('ana'), '{"type": "offer", "sdp": "falso"}');
select tests.login('ana');
select is(sync_voice(tests.seat('ana')) -> 'signals',
  jsonb_build_array(jsonb_build_object('from', tests.seat('caio'), 'signal', '{"type": "offer", "sdp": "2"}'::jsonb)),
  'ana recebe só o último, e nada em nome da bia');
select is(sync_voice(tests.seat('ana')) -> 'signals', '[]'::jsonb, 'entregue, o sinal some do banco');
select is(sync_voice(tests.seat('bia')), null, 'ninguém pega os sinais de outra pessoa');

-- Uma sala por vez
select tests.enter('caio', 2);
select tests.login('ana');
select is(tests.names(voice_room(tests.community(1))), 'bia,ana', 'entrar em outra sala tira da primeira');
select send_voice_signal(tests.seat('ana'), tests.seat('caio'), '{"type": "offer"}');
reset role;
select is((select count(*) from private.voice_signals), 0::bigint, 'e não dá para ligar para quem está em outra sala');
create temp table antigo as select tests.seat('caio') as seat;
grant select on antigo to authenticated;
select tests.enter('caio');
select is(sync_voice((select seat from antigo)), null, 'a aba antiga descobre que perdeu o lugar');
select leave_voice((select seat from antigo));
select is(tests.names(voice_room(tests.community(1))), 'bia,ana,caio', 'e sair por ela não derruba a nova');

-- Oito lugares
select tests.enter('gente' || n) from generate_series(1, 5) n;
select throws_ok($$select tests.enter('gente6')$$, 'PT409', 'A sala está cheia. Cabem 8 pessoas.', 'a nona pessoa não entra');
select lives_ok($$select tests.enter('gente5')$$, 'quem já está pode entrar de novo');
reset role;
update private.voice_seats set seen_at = now() - interval '91 seconds' where person_id = tests.id('gente1');
select tests.login('gente2');
select is(tests.names(voice_room(tests.community(1))), 'bia,ana,caio,gente2,gente3,gente4,gente5', 'quem sumiu sai da lista');
select lives_ok($$select tests.enter('gente6')$$, 'e libera o lugar');

-- Moderação
select tests.login('gente2');
select throws_ok($$select moderate_voice(tests.community(1), tests.id('gente3'), false)$$, 'PT403', null, 'participante não tira ninguém');
select tests.login('bia');
select throws_ok($$select moderate_voice(tests.community(1), tests.id('ana'), false)$$, 'PT403', null, 'moderação não tira a pessoa responsável');
select moderate_voice(tests.community(1), tests.id('gente2'), false);
select moderate_voice(tests.community(1), tests.id('gente2'), false);
select is(tests.names(voice_room(tests.community(1))), 'bia,ana,caio,gente3,gente4,gente5,gente6', 'mas tira participante');
select is((select count(*) from moderation_actions where action = 'voice_remove'), 1::bigint, 'e fica no registro, uma vez só');
select throws_ok($$select tests.enter('gente2')$$, 'PT403', 'A moderação tirou você da sala. Tente de novo mais tarde.', 'quem foi tirado não volta');
select tests.login('gente2');
delete from community_members where user_id = tests.id('gente2');
insert into community_members (community_id) values (tests.community(1));
select is(voice_room(tests.community(1)) ->> 'access', 'removed', 'nem saindo e entrando de novo na comunidade');
reset role;
update community_members set joined_at = now() - interval '4 days' where user_id = tests.id('gente2');
update moderation_actions set created_at = now() - interval '1 hour' where action = 'voice_remove';
select tests.login('bia');
select moderate_voice(tests.community(1), tests.id('gente2'), true);
select lives_ok($$select tests.enter('gente2')$$, 'a moderação pode deixar voltar antes');
reset role;
update moderation_actions set created_at = now() - interval '25 hours' where action in ('voice_remove', 'voice_allow');
delete from moderation_actions where action = 'voice_allow';
select tests.login('gente2');
select is(voice_room(tests.community(1)) ->> 'access', 'open', 'e em 24 horas a pessoa volta sozinha');

-- Sair
delete from community_members where user_id = tests.id('gente2');
select is(tests.seat('gente2'), null, 'quem sai da comunidade sai da sala');
select tests.login('gente3');
select leave_voice(tests.seat('gente4'));
select isnt(tests.seat('gente4'), null, 'ninguém tira outra pessoa por "sair"');
select leave_voice(tests.seat('gente3'));
select is(tests.seat('gente3'), null, 'sair da sala libera o lugar');

-- Limites
reset role;
update private.voice_seats set sent = 299 where person_id = tests.id('caio');
select tests.login('caio');
select lives_ok($$select send_voice_signal(tests.seat('caio'), tests.seat('ana'), '{"type": "offer"}')$$, 'o sinal de número 300 ainda passa');
select throws_ok($$select send_voice_signal(tests.seat('caio'), tests.seat('ana'), '{"type": "offer"}')$$, 'PT429', null, 'e o seguinte não');
reset role;
insert into private.voice_entries (person_id) select tests.id('gente7') from generate_series(1, 20);
select throws_ok($$select tests.enter('gente7')$$, 'PT429', null, 'entrar e sair sem parar tem limite');
reset role;
update private.voice_entries set entered_at = now() - interval '11 minutes' where person_id = tests.id('gente7');
select lives_ok($$select tests.enter('gente7')$$, 'que passa em 10 minutos');
reset role;
select is((select count(*) from private.voice_entries where person_id = tests.id('gente7')), 1::bigint, 'e o banco esquece as entradas antigas');

-- Excluir a conta
delete from auth.users where id = tests.id('gente7');
select is(tests.seat('gente7'), null, 'quem exclui a conta sai da sala');
select tests.login('gente5');

-- Avisos na hora
select ok(not private.is_my_voice_topic('voice:' || tests.seat('ana')), 'ninguém escuta os avisos de outra pessoa');
select tests.login('ana');
select ok(private.is_my_voice_topic('voice:' || tests.seat('ana')), 'só os próprios');

select * from finish();
rollback;
