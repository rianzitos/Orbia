-- ORBIA · Sala de voz nas comunidades
--
-- A voz não passa por aqui: vai direto de um navegador para o outro (WebRTC). O banco faz
-- duas coisas que os navegadores não conseguem fazer sozinhos:
--   decidir  → quem pode entrar, quantas pessoas cabem e quem a moderação tirou;
--   entregar → os "sinais", bilhetes que dois navegadores trocam para se encontrarem.

-- O aviso na hora usa o Realtime do Supabase, que pode estar desligado num ambiente local antigo.
do $$
begin
  if to_regclass('realtime.messages') is null then
    raise exception 'O Realtime está desligado. Rode "npm run db:stop", depois "npm run db:start", e aplique de novo.';
  end if;
end $$;

-- Tirar alguém da sala e deixar voltar ficam no registro da moderação, como qualquer decisão.
alter type public.moderation_action_type add value 'voice_remove';
alter type public.moderation_action_type add value 'voice_allow';

-- Quem está na sala agora ------------------------------------------------------------------------
-- Tudo em "private": o navegador não lê nem escreve aqui, só pelas funções do fim do arquivo.

create table private.voice_seats (
  -- Quem entra recebe sempre um número maior do que o de quem já estava. É assim que dois
  -- navegadores combinam, sem conversar, quem liga para quem: quem chegou por último liga.
  id           bigint generated always as identity primary key,
  community_id uuid not null references public.communities (id) on delete cascade,
  -- Uma sala por vez. Entrar em outra aba tira a pessoa da primeira.
  person_id    uuid not null unique references public.profiles (id) on delete cascade,
  -- O navegador dá sinal de vida a cada 20 segundos. Parou por 90, a pessoa não está mais lá.
  seen_at      timestamptz not null default now(),
  -- Quantos sinais já mandou. Serve só para limitar.
  sent         int not null default 0
);
create index voice_seats_community_idx on private.voice_seats (community_id);

-- O sinal traz o endereço de rede da pessoa, então vive o mínimo: some ao ser entregue ou quando
-- um dos dois sai. Cada par guarda só o último, e ninguém consegue encher a tabela.
create table private.voice_signals (
  from_seat bigint not null references private.voice_seats (id) on delete cascade,
  to_seat   bigint not null references private.voice_seats (id) on delete cascade,
  signal    jsonb not null check (octet_length(signal::text) <= 20000),
  primary key (to_seat, from_seat)
);
create index voice_signals_from_idx on private.voice_signals (from_seat);

-- Entradas dos últimos 10 minutos. Cada uma avisa todo mundo da sala, e o plano gratuito do
-- Supabase tem uma cota de avisos: entrar e sair sem parar gastaria a do mês inteiro.
create table private.voice_entries (
  person_id  uuid not null references public.profiles (id) on delete cascade,
  entered_at timestamptz not null default now()
);
create index voice_entries_person_idx on private.voice_entries (person_id);

-- Quem pode entrar ----------------------------------------------------------------------------------

-- access: "open", "outsider" (não participa), "waiting" (chegou há pouco) ou "removed" (a
-- moderação tirou). opens_at diz quando passa a poder.
--
-- Em plpgsql, e não sql: o Postgres não deixa usar um valor novo de enum na mesma transação em
-- que ele nasceu, e uma função sql seria conferida agora.
create function private.voice_access(
  p_community uuid, p_person uuid, out access text, out opens_at timestamptz
)
language plpgsql stable
set search_path = ''
as $$
declare
  member public.community_members;
  last_action public.moderation_action_type;
  last_time timestamptz;
begin
  select * into member from public.community_members
  where community_id = p_community and user_id = p_person;
  if member.user_id is null then
    access := 'outsider';
    return;
  end if;

  select a.action, a.created_at into last_action, last_time
  from public.moderation_actions a
  where a.community_id = p_community and a.target_id = p_person
    and a.action in ('voice_remove', 'voice_allow')
  order by a.created_at desc limit 1;
  if last_action = 'voice_remove' and last_time > now() - interval '24 hours' then
    access := 'removed';
    opens_at := last_time + interval '24 hours';
    return;
  end if;

  -- Três dias de casa, para ninguém criar uma conta só para atrapalhar a conversa. Quem cuida da
  -- comunidade não espera: senão, quem acabou de criar uma ficaria de fora da própria sala.
  if member.role = 'member' and member.joined_at > now() - interval '3 days' then
    access := 'waiting';
    opens_at := member.joined_at + interval '3 days';
    return;
  end if;

  access := 'open';
end;
$$;

create function private.voice_people(p_community uuid)
returns jsonb
language sql stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'seat', s.id,
    'person_id', p.id,
    'username', p.username,
    'display_name', p.display_name,
    'avatar_path', p.avatar_path,
    'role', m.role
  ) order by s.id), '[]'::jsonb)
  from private.voice_seats s
  join public.profiles p on p.id = s.person_id
  join public.community_members m on m.community_id = s.community_id and m.user_id = s.person_id
  where s.community_id = p_community and s.seen_at > now() - interval '90 seconds'
$$;

-- "skip locked": se duas pessoas limparem ao mesmo tempo, cada uma cuida de umas linhas.
create function private.clear_voice_seats(p_community uuid)
returns void
language sql
set search_path = ''
as $$
  delete from private.voice_seats where id in (
    select id from private.voice_seats
    where community_id = p_community and seen_at <= now() - interval '90 seconds'
    for update skip locked)
$$;

-- Avisar na hora ------------------------------------------------------------------------------------
-- O aviso é vazio: só diz "vá buscar as novidades", e o navegador chama sync_voice(). Assim nada
-- da pessoa passa pelo Realtime, que guarda as mensagens por alguns dias.

create function private.nudge_voice_seat(p_seat bigint)
returns void
language sql security definer
set search_path = ''
as $$ select realtime.send('{}'::jsonb, 'sync', 'voice:' || p_seat, true) $$;

create function private.announce_voice_seat()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  changed private.voice_seats := coalesce(new, old);
begin
  perform private.nudge_voice_seat(s.id)
  from private.voice_seats s where s.community_id = changed.community_id and s.id <> changed.id;
  if tg_op = 'DELETE' then
    perform private.nudge_voice_seat(old.id); -- para quem saiu sem querer ficar sabendo
  end if;
  return null;
end;
$$;

create trigger announce_seat
  after insert or delete on private.voice_seats
  for each row execute function private.announce_voice_seat();

create function private.leave_voice_with_community()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from private.voice_seats where community_id = old.community_id and person_id = old.user_id;
  return null;
end;
$$;

-- Quem sai da comunidade sai da sala.
create trigger leave_voice
  after delete on public.community_members
  for each row execute function private.leave_voice_with_community();

-- Cada pessoa escuta só os avisos do próprio lugar. Não há política de INSERT: ninguém fala no
-- canal, só o banco.
create function private.is_my_voice_topic(p_topic text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.voice_seats
    where person_id = (select auth.uid()) and 'voice:' || id = p_topic
  )
$$;

create policy "cada pessoa escuta o próprio lugar na sala" on realtime.messages
  for select to authenticated
  using (extension = 'broadcast' and private.is_my_voice_topic((select realtime.topic())));

-- O que o navegador chama ------------------------------------------------------------------------------

-- Antes de entrar: se pode, desde quando, e quem está lá. Só participantes veem quem está.
create function public.voice_room(p_community_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'access', a.access,
    'opens_at', a.opens_at,
    'people', case when a.access = 'outsider' then '[]'::jsonb
                   else private.voice_people(p_community_id) end)
  from private.voice_access(p_community_id, (select auth.uid())) a
$$;

create function public.enter_voice(p_community_id uuid)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  my_access text;
  my_seat bigint;
begin
  select access into my_access from private.voice_access(p_community_id, me);
  if my_access <> 'open' then
    raise sqlstate 'PT403' using message = case my_access
      when 'waiting' then 'A sala é para quem participa há pelo menos 3 dias.'
      when 'removed' then 'A moderação tirou você da sala. Tente de novo mais tarde.'
      else 'Participe da comunidade para entrar na sala.'
    end;
  end if;

  delete from private.voice_entries where entered_at <= now() - interval '10 minutes';
  if (select count(*) from private.voice_entries where person_id = me) >= 20 then
    raise sqlstate 'PT429' using
      message = 'Você entrou muitas vezes em pouco tempo. Espere uns 10 minutos.';
  end if;
  insert into private.voice_entries (person_id) values (me);

  -- Uma entrada por vez em cada comunidade. Sem isto, duas pessoas poderiam ocupar juntas o
  -- último lugar, ou receber números fora de ordem.
  perform 1 from public.communities where id = p_community_id for no key update;
  perform private.clear_voice_seats(p_community_id);
  delete from private.voice_seats where person_id = me;

  -- Cada pessoa manda a própria voz para todas as outras. Com mais de 8, a internet de casa não
  -- dá conta.
  if (select count(*) from private.voice_seats where community_id = p_community_id) >= 8 then
    raise sqlstate 'PT409' using message = 'A sala está cheia. Cabem 8 pessoas.';
  end if;

  insert into private.voice_seats (community_id, person_id) values (p_community_id, me)
  returning id into my_seat;
  return jsonb_build_object('seat', my_seat, 'people', private.voice_people(p_community_id));
end;
$$;

-- Uma chamada só faz o sinal de vida, a lista de quem está e a entrega dos sinais. Devolve nulo
-- quando o lugar não existe mais: saiu, foi tirada ou entrou por outra aba.
create function public.sync_voice(p_seat bigint)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  community uuid;
  delivered jsonb;
begin
  update private.voice_seats set seen_at = now()
  where id = p_seat and person_id = auth.uid()
  returning community_id into community;
  if community is null then
    return null;
  end if;

  perform private.clear_voice_seats(community);

  with taken as (
    delete from private.voice_signals where to_seat = p_seat returning from_seat, signal
  )
  select coalesce(jsonb_agg(jsonb_build_object('from', from_seat, 'signal', signal)), '[]'::jsonb)
  into delivered from taken;

  return jsonb_build_object('people', private.voice_people(community), 'signals', delivered);
end;
$$;

-- Quem recebe confia em "from" porque é o banco que preenche: não dá para ligar em nome de outra
-- pessoa nem para quem está em outra sala.
create function public.send_voice_signal(p_seat bigint, p_to bigint, p_signal jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  is_waiting boolean;
begin
  if p_signal ->> 'type' is distinct from 'offer' and p_signal ->> 'type' is distinct from 'answer' then
    raise sqlstate 'PT400' using message = 'Sinal inválido.';
  end if;

  -- Uma noite inteira de conversa não chega perto de 300.
  update private.voice_seats set sent = sent + 1 where id = p_seat and person_id = auth.uid() and sent < 300;
  if not found then
    if exists (select 1 from private.voice_seats where id = p_seat and person_id = auth.uid()) then
      raise sqlstate 'PT429' using message = 'Muitas ligações seguidas. Saia da sala e entre de novo.';
    end if;
    return; -- o lugar não existe mais, e o navegador descobre isso em sync_voice()
  end if;

  select exists (select 1 from private.voice_signals where from_seat = p_seat and to_seat = p_to)
  into is_waiting;

  insert into private.voice_signals (from_seat, to_seat, signal)
  select mine.id, other.id, p_signal
  from private.voice_seats mine
  join private.voice_seats other on other.community_id = mine.community_id and other.id <> mine.id
  where mine.id = p_seat and mine.person_id = auth.uid() and other.id = p_to
  on conflict (to_seat, from_seat) do update set signal = excluded.signal;

  -- Nenhuma linha: a outra pessoa acabou de sair. Não é erro. E se já havia um sinal esperando, o
  -- aviso dele ainda vale.
  if found and not is_waiting then
    perform private.nudge_voice_seat(p_to);
  end if;
end;
$$;

create function public.leave_voice(p_seat bigint)
returns void
language sql security definer
set search_path = ''
as $$ delete from private.voice_seats where id = p_seat and person_id = (select auth.uid()) $$;

-- Tirar da sala vale por 24 horas. p_allow = true desfaz antes disso.
create function public.moderate_voice(p_community_id uuid, p_person_id uuid, p_allow boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  my_role public.community_role;
  their_role public.community_role;
  is_out boolean;
begin
  select role into my_role from public.community_members
  where community_id = p_community_id and user_id = me;
  if my_role is null or my_role = 'member' then
    raise sqlstate 'PT403' using message = 'Só a moderação da comunidade pode fazer isso.';
  end if;

  select role into their_role from public.community_members
  where community_id = p_community_id and user_id = p_person_id;
  if their_role is null then
    raise sqlstate 'PT404' using message = 'Esta pessoa não participa mais da comunidade.';
  end if;
  if their_role = 'owner' or p_person_id = me or (their_role = 'moderator' and my_role <> 'owner') then
    raise sqlstate 'PT403' using message = 'Só a pessoa responsável pela comunidade tira quem modera.';
  end if;

  select access = 'removed' into is_out from private.voice_access(p_community_id, p_person_id);
  if is_out is distinct from p_allow then
    return; -- já está do jeito pedido: clique repetido ou outra pessoa decidiu antes
  end if;

  insert into public.moderation_actions (community_id, moderator_id, target_type, target_id, action)
  values (p_community_id, me, 'member', p_person_id,
          case when p_allow then 'voice_allow' else 'voice_remove' end::public.moderation_action_type);

  if not p_allow then
    delete from private.voice_seats where community_id = p_community_id and person_id = p_person_id;
  end if;
end;
$$;

revoke all on function
  private.voice_access(uuid, uuid), private.voice_people(uuid), private.clear_voice_seats(uuid),
  private.nudge_voice_seat(bigint), private.announce_voice_seat(),
  private.leave_voice_with_community(), private.is_my_voice_topic(text),
  public.voice_room(uuid), public.enter_voice(uuid), public.sync_voice(bigint),
  public.send_voice_signal(bigint, bigint, jsonb), public.leave_voice(bigint),
  public.moderate_voice(uuid, uuid, boolean)
from public, anon, authenticated;

grant execute on function
  private.is_my_voice_topic(text),
  public.voice_room(uuid), public.enter_voice(uuid), public.sync_voice(bigint),
  public.send_voice_signal(bigint, bigint, jsonb), public.leave_voice(bigint),
  public.moderate_voice(uuid, uuid, boolean)
to authenticated;
