-- ORBIA · Notificações
--
-- Não existe uma tabela de notificações: elas são calculadas a partir dos comentários e
-- votos, que já estão guardados. Não ocupa espaço, e um comentário apagado ou removido
-- pela moderação deixa de notificar sem nenhum código para isso.
--
-- A única coisa nova guardada por pessoa é quando ela olhou pela última vez.

-- A quem uma resposta responde -----------------------------------------------------------
-- No último nível a resposta é pendurada ao lado (ver before_comment_write), e o
-- parent_comment_id passa a apontar para outro comentário. Sem esta coluna, a pessoa
-- respondida nunca ficaria sabendo.

alter table public.comments
  add column reply_to_id uuid references public.comments (id) on delete set null;

update public.comments set reply_to_id = parent_comment_id where parent_comment_id is not null;

create index comments_reply_to_idx on public.comments (reply_to_id) where reply_to_id is not null;

create or replace function private.before_comment_write()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  parent public.comments;
begin
  if tg_op = 'UPDATE' then
    if new.body is distinct from old.body and new.deleted_at is null and new.removed_at is null
       and old.removed_at is null then
      new.updated_at := now();
    end if;
    return new;
  end if;

  if new.parent_comment_id is null then
    new.depth := 0;
    return new;
  end if;

  select * into parent from public.comments where id = new.parent_comment_id;
  if parent.id is null or parent.post_id <> new.post_id then
    raise sqlstate 'PT400' using message = 'O comentário que você está respondendo não existe mais.';
  end if;
  if parent.deleted_at is not null or parent.removed_at is not null then
    raise sqlstate 'PT400' using message = 'Não dá para responder a um comentário apagado.';
  end if;
  new.reply_to_id := parent.id;
  -- No último nível a resposta fica ao lado, não mais fundo.
  if parent.depth >= 2 then
    new.parent_comment_id := parent.parent_comment_id;
    new.depth := 2;
  else
    new.depth := parent.depth + 1;
  end if;
  return new;
end;
$$;

-- Quando a pessoa olhou pela última vez ------------------------------------------------------
-- Fica em "private", e não em profiles, porque o perfil é público: qualquer um saberia
-- quando você esteve no site.

create table private.notification_visits (
  person_id uuid primary key references public.profiles (id) on delete cascade,
  seen_at   timestamptz not null
);

-- O que aconteceu com o que é meu ---------------------------------------------------------------
-- Uma linha por comentário, e uma só para todos os votos de uma publicação.

-- Sem este índice, achar os votos recentes leria todos os votos de cada publicação.
create index votes_recent_up_idx on public.votes (post_id, created_at) where value = 1;

create function private.notifications_since(p_person uuid, p_after timestamptz)
returns table (kind text, post_id uuid, comment_id uuid, happened_at timestamptz)
language sql stable
set search_path = ''
as $$
  -- Responderam um comentário meu.
  select 'reply', c.post_id, c.id, c.created_at
  from public.comments mine
  join public.comments c on c.reply_to_id = mine.id
  join public.posts p on p.id = c.post_id
  where mine.author_id = p_person
    and c.author_id <> p_person
    and c.created_at > p_after
    and c.deleted_at is null and c.removed_at is null and p.removed_at is null

  union all

  -- Comentaram numa publicação minha. Respostas ficam de fora: duas pessoas conversando
  -- entre si no meu post não são assunto meu.
  select 'comment', p.id, c.id, c.created_at
  from public.posts p
  join public.comments c on c.post_id = p.id
  where p.author_id = p_person
    and c.parent_comment_id is null
    and c.author_id <> p_person
    and c.created_at > p_after
    and c.deleted_at is null and c.removed_at is null and p.removed_at is null

  union all

  -- Votaram a favor. Voto contra não avisa ninguém.
  select 'votes', p.id, null, max(v.created_at)
  from public.posts p
  join public.votes v on v.post_id = p.id
  where p.author_id = p_person
    and p.removed_at is null
    and v.value = 1
    and v.user_id <> p_person
    and v.created_at > p_after
  group by p.id
$$;

create function private.notifications_seen_at(p_person uuid)
returns timestamptz
language sql stable
set search_path = ''
as $$
  select coalesce(
    (select v.seen_at from private.notification_visits v where v.person_id = p_person),
    '-infinity'
  )
$$;

-- O que o site chama ----------------------------------------------------------------------------
-- SECURITY DEFINER porque o voto é privado: a pessoa não pode ler quem votou, só saber
-- quantos foram. Por isso as funções devolvem a soma e nunca um nome.

-- O número do sininho.
create function public.unread_notifications()
returns integer
language sql stable security definer
set search_path = ''
as $$
  select count(*)::integer
  from private.notifications_since(
    (select auth.uid()),
    greatest(private.notifications_seen_at((select auth.uid())), now() - interval '60 days')
  )
$$;

-- A lista, da mais nova para a mais antiga. Vai até 60 dias atrás.
create function public.my_notifications()
returns table (
  kind text,
  post_id uuid,
  post_title text,
  comment_id uuid,
  excerpt text,
  actor_username text,
  actor_name text,
  actor_avatar_path text,
  vote_count integer,
  happened_at timestamptz,
  is_new boolean
)
language sql stable security definer
set search_path = ''
as $$
  select
    n.kind,
    n.post_id,
    p.title,
    n.comment_id,
    left(c.body, 300),
    a.username,
    a.display_name,
    a.avatar_path,
    case when n.kind = 'votes' then
      p.up_count - (select count(*) from public.votes v
                    where v.post_id = p.id and v.user_id = p.author_id and v.value = 1)::integer
    end,
    n.happened_at,
    n.happened_at > private.notifications_seen_at((select auth.uid()))
  from private.notifications_since((select auth.uid()), now() - interval '60 days') n
  join public.posts p on p.id = n.post_id
  left join public.comments c on c.id = n.comment_id
  left join public.profiles a on a.id = c.author_id
  order by n.happened_at desc, n.comment_id
  limit 50
$$;

-- p_until é a hora da notificação mais nova que apareceu na tela. Usar now() marcaria como
-- vista uma que chegou entre carregar a lista e chamar esta função.
create function public.see_notifications(p_until timestamptz)
returns void
language sql security definer
set search_path = ''
as $$
  insert into private.notification_visits as v (person_id, seen_at)
  values ((select auth.uid()), least(p_until, now()))
  on conflict (person_id) do update set seen_at = greatest(v.seen_at, excluded.seen_at)
$$;

revoke all on function
  private.notifications_since(uuid, timestamptz), private.notifications_seen_at(uuid),
  public.unread_notifications(), public.my_notifications(), public.see_notifications(timestamptz)
from public, anon, authenticated;

grant execute on function
  public.unread_notifications(), public.my_notifications(), public.see_notifications(timestamptz)
to authenticated;
