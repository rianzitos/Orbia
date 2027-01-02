-- ORBIA · Excluir a própria conta
--
-- O perfil, o e-mail e os votos somem sempre. Com o que a pessoa escreveu, ela escolhe:
--   deixar  → continua no ar, sem autor;
--   apagar  → some, menos onde outras pessoas responderam. Ali fica um aviso no lugar, porque
--             apagar a conta de uma pessoa não pode levar junto o que as outras escreveram.

-- Conteúdo pode ficar sem autor --------------------------------------------------------------
-- "Sem autor" é nulo, e não um perfil genérico por pessoa, que ligaria uma publicação à outra.
-- Antes, apagar o perfil apagava em cascata todas as publicações e as conversas nelas.

alter table public.posts
  alter column author_id drop not null,
  drop constraint posts_author_id_fkey,
  add constraint posts_author_id_fkey
    foreign key (author_id) references public.profiles (id) on delete set null,
  -- Preenchido quando o texto foi apagado e a conversa ficou.
  add column deleted_at timestamptz,
  drop constraint text_needs_body,
  add constraint text_needs_body
    check (type <> 'text' or char_length(btrim(body)) > 0 or deleted_at is not null);

alter table public.comments
  alter column author_id drop not null,
  drop constraint comments_author_id_fkey,
  add constraint comments_author_id_fkey
    foreign key (author_id) references public.profiles (id) on delete set null;

-- Uma denúncia continua valendo depois que quem denunciou vai embora.
alter table public.reports
  alter column reporter_id drop not null,
  drop constraint reports_reporter_id_fkey,
  add constraint reports_reporter_id_fkey
    foreign key (reporter_id) references public.profiles (id) on delete set null;

-- As consultas aceitam conteúdo sem autor -------------------------------------------------------
-- O que muda em cada uma: join vira left join, e a comparação com o autor aceita nulo. O nome
-- já sai pronto daqui; author_username nulo é o que diz ao site que não há perfil para abrir.

create or replace view public.feed_posts
with (security_invoker = true)
as
select
  p.id,
  p.type,
  p.title,
  left(p.body, 420)                as excerpt,
  char_length(p.body) > 420        as is_truncated,
  p.body,  -- só a página da publicação pede esta coluna; o feed fica com o trecho
  p.image_path,
  p.image_width,
  p.image_height,
  p.image_alt,
  p.up_count,
  p.down_count,
  p.score,
  p.comment_count,
  p.hot_rank,
  p.created_at,
  p.updated_at,
  p.removed_at,
  p.search,
  p.community_id,
  c.slug                           as community_slug,
  c.name                           as community_name,
  p.author_id,
  a.username                       as author_username,
  coalesce(a.display_name, 'Usuário excluído') as author_name,
  a.avatar_path                    as author_avatar_path,
  coalesce((
    select v.value from public.votes v
    where v.post_id = p.id and v.user_id = (select auth.uid())
  ), 0)::smallint                  as my_vote,
  exists (
    select 1 from public.community_members m
    where m.community_id = p.community_id and m.user_id = (select auth.uid())
  )                                as in_my_orbit,
  case when p.type = 'tier_list' then (
    select jsonb_agg(
      jsonb_build_object(
        'label', t.label,
        'color_key', t.color_key,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object('label', i.label, 'image_path', i.image_path) order by i.position)
          from public.tier_items i where i.tier_id = t.id
        ), '[]'::jsonb)
      ) order by t.position)
    from public.tiers t where t.post_id = p.id
  ) end                            as tiers,
  (
    select jsonb_build_object(
      'id', o.id, 'author_name', coalesce(w.display_name, 'Usuário excluído'))
    from public.posts o
    left join public.profiles w on w.id = o.author_id
    where o.id = p.origin_id and o.removed_at is null
  )                                as origin,
  p.deleted_at
from public.posts p
join public.communities c on c.id = p.community_id
left join public.profiles a on a.id = p.author_id;

create or replace function public.save_tier_list(
  p_id uuid,
  p_community_id uuid,
  p_title text,
  p_body text,
  p_tiers jsonb,
  p_pool jsonb default '[]'::jsonb,
  p_origin_id uuid default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  existing public.posts;
  tier record;
  new_tier_id uuid;
  item_total integer;
begin
  if me is null then
    raise sqlstate 'PT401' using message = 'Entre na sua conta para publicar.';
  end if;
  if jsonb_typeof(p_tiers) is distinct from 'array' or jsonb_typeof(p_pool) is distinct from 'array' then
    raise sqlstate 'PT400' using message = 'Formato de tier list inválido.';
  end if;
  if jsonb_array_length(p_tiers) not between 2 and 8 then
    raise sqlstate 'PT400' using message = 'Uma tier list precisa ter de 2 a 8 categorias.';
  end if;

  select coalesce(sum(jsonb_array_length(coalesce(t -> 'items', '[]'::jsonb))), 0)
    into item_total from jsonb_array_elements(p_tiers) as t;
  if item_total < 1 then
    raise sqlstate 'PT400' using message = 'Coloque pelo menos um item em alguma categoria.';
  end if;
  if item_total + jsonb_array_length(p_pool) > 60 then
    raise sqlstate 'PT400' using message = 'Uma tier list pode ter até 60 itens.';
  end if;

  -- Imagem de item só da própria pasta de quem publica.
  if exists (
    select 1
    from jsonb_array_elements(p_tiers || jsonb_build_array(jsonb_build_object('items', p_pool))) as t,
         jsonb_array_elements(coalesce(t -> 'items', '[]'::jsonb)) as i
    where i ->> 'image_path' is not null and i ->> 'image_path' not like me::text || '/%'
  ) then
    raise sqlstate 'PT403' using message = 'Você só pode usar imagens que você enviou.';
  end if;

  select * into existing from public.posts where id = p_id for update;

  if existing.id is null then
    if not private.is_member(p_community_id) then
      raise sqlstate 'PT403' using message = 'Entre na comunidade para publicar nela.';
    end if;
    insert into public.posts (id, community_id, author_id, type, title, body, origin_id)
    values (
      p_id, p_community_id, me, 'tier_list', p_title, coalesce(p_body, ''),
      -- Se a original saiu do ar enquanto a pessoa classificava, a versão sai sem a referência.
      (select o.id from public.posts o
       where o.id = p_origin_id and o.type = 'tier_list' and o.removed_at is null)
    );
  else
    -- "is distinct from", e não "<>": numa publicação sem autor, "<>" daria nulo, o IF não
    -- entraria e qualquer pessoa poderia editar.
    if existing.author_id is distinct from me or existing.type <> 'tier_list' or existing.removed_at is not null then
      raise sqlstate 'PT403' using message = 'Você não pode editar esta publicação.';
    end if;
    update public.posts set title = p_title, body = coalesce(p_body, ''), updated_at = now() where id = p_id;
    delete from public.tier_items where post_id = p_id;
    delete from public.tiers where post_id = p_id;
  end if;

  for tier in select value, ordinality from jsonb_array_elements(p_tiers) with ordinality loop
    insert into public.tiers (post_id, label, color_key, position)
    values (p_id, tier.value ->> 'label',
            coalesce(tier.value ->> 'color_key', 'violet')::public.tier_color, tier.ordinality - 1)
    returning id into new_tier_id;

    insert into public.tier_items (post_id, tier_id, label, image_path, position)
    select p_id, new_tier_id, i.value ->> 'label', i.value ->> 'image_path', i.ordinality - 1
    from jsonb_array_elements(coalesce(tier.value -> 'items', '[]'::jsonb)) with ordinality as i;
  end loop;

  insert into public.tier_items (post_id, tier_id, label, image_path, position)
  select p_id, null, i.value ->> 'label', i.value ->> 'image_path', i.ordinality - 1
  from jsonb_array_elements(p_pool) with ordinality as i;

  return p_id;
end;
$$;

create or replace function public.moderation_queue(p_community_id uuid)
returns table (
  target_type public.report_target,
  target_id uuid,
  post_id uuid,
  title text,
  excerpt text,
  author_username text,
  report_count bigint,
  reasons public.report_reason[],
  details text[],
  first_reported_at timestamptz
)
language sql stable
set search_path = ''
as $$
  select
    r.target_type,
    r.target_id,
    coalesce(p.id, c.post_id),
    coalesce(p.title, cp.title),
    left(coalesce(p.body, c.body), 400),
    a.username,
    count(*),
    array_agg(distinct r.reason),
    coalesce(array_agg(r.details) filter (where r.details <> ''), '{}'),
    min(r.created_at)
  from public.reports r
  left join public.posts p on r.target_type = 'post' and p.id = r.target_id
  left join public.comments c on r.target_type = 'comment' and c.id = r.target_id
  left join public.posts cp on cp.id = c.post_id
  left join public.profiles a on a.id = coalesce(p.author_id, c.author_id)
  where r.community_id = p_community_id
    and r.status = 'open'
    and private.is_moderator(p_community_id)
  group by r.target_type, r.target_id, p.id, c.post_id, p.title, cp.title, p.body, c.body, a.username
  order by count(*) desc, min(r.created_at)
$$;

create or replace function public.search_posts(p_query text, p_limit integer default 20, p_offset integer default 0)
returns setof public.feed_posts
language sql stable
set search_path = ''
as $$
  with q as (
    select websearch_to_tsquery('portuguese', private.unaccent_immutable(p_query)) as ts,
           private.like_pattern(p_query) as pattern
  )
  select f.*
  from public.feed_posts f, q
  where char_length(btrim(p_query)) >= 2
    and f.removed_at is null
    and f.deleted_at is null
    and (f.search @@ q.ts or private.fold(f.title) like q.pattern)
  order by ts_rank(f.search, q.ts) desc, f.created_at desc, f.id
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
$$;

-- Comunidades não ficam sem responsável --------------------------------------------------------------

-- Quem herda: quem modera e entrou primeiro; sem moderação, quem participa há mais tempo.
create function private.heir_of(p_community uuid, p_leaving uuid)
returns uuid
language sql stable
set search_path = ''
as $$
  select m.user_id
  from public.community_members m
  where m.community_id = p_community and m.user_id <> p_leaving
  order by (m.role = 'moderator') desc, m.joined_at, m.user_id
  limit 1
$$;

create function private.hand_over(p_community uuid, p_person uuid)
returns void
language sql
set search_path = ''
as $$
  update public.community_members set role = 'owner'
  where community_id = p_community and user_id = p_person;

  -- Fica no registro da moderação, e é daqui que sai a notificação.
  insert into public.moderation_actions (community_id, target_type, target_id, action, reason)
  values (p_community, 'member', p_person, 'set_role', 'owner');
$$;

-- Sobrou uma comunidade sem ninguém, mas com publicações: a primeira pessoa a entrar assume.
create function private.adopt_community()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.community_members
    where community_id = new.community_id and role = 'owner'
  ) then
    perform private.hand_over(new.community_id, new.user_id);
  end if;
  return null;
end;
$$;

-- Triggers rodam em ordem alfabética, e este precisa vir depois de "member_count", que trava a
-- linha da comunidade. Se duas pessoas entrarem juntas, a segunda espera e já acha um responsável.
create trigger orphan_community
  after insert on public.community_members
  for each row execute function private.adopt_community();

-- Herdar uma comunidade vira notificação -----------------------------------------------------------------

create index moderation_actions_role_idx on public.moderation_actions (target_id)
  where action = 'set_role';

-- Mudar as colunas que uma função devolve pede apagar e criar de novo.
drop function public.my_notifications();
drop function private.notifications_since(uuid, timestamptz);

create function private.notifications_since(p_person uuid, p_after timestamptz)
returns table (kind text, post_id uuid, comment_id uuid, community_id uuid, happened_at timestamptz)
language sql stable
set search_path = ''
as $$
  -- Responderam um comentário meu.
  select 'reply', c.post_id, c.id, p.community_id, c.created_at
  from public.comments mine
  join public.comments c on c.reply_to_id = mine.id
  join public.posts p on p.id = c.post_id
  where mine.author_id = p_person
    and c.author_id is distinct from p_person
    and c.created_at > p_after
    and c.deleted_at is null and c.removed_at is null and p.removed_at is null

  union all

  -- Comentaram numa publicação minha. Respostas ficam de fora: duas pessoas conversando
  -- entre si no meu post não são assunto meu.
  select 'comment', p.id, c.id, p.community_id, c.created_at
  from public.posts p
  join public.comments c on c.post_id = p.id
  where p.author_id = p_person
    and c.parent_comment_id is null
    and c.author_id is distinct from p_person
    and c.created_at > p_after
    and c.deleted_at is null and c.removed_at is null and p.removed_at is null

  union all

  -- Votaram a favor. Voto contra não avisa ninguém.
  select 'votes', p.id, null, p.community_id, max(v.created_at)
  from public.posts p
  join public.votes v on v.post_id = p.id
  where p.author_id = p_person
    and p.removed_at is null
    and v.value = 1
    and v.user_id <> p_person
    and v.created_at > p_after
  group by p.id

  union all

  -- Uma comunidade passou a ser minha.
  select 'owner', null, null, a.community_id, a.created_at
  from public.moderation_actions a
  where a.target_id = p_person
    and a.action = 'set_role'
    and a.reason = 'owner'
    and a.created_at > p_after
$$;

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
  community_slug text,
  community_name text,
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
    -- Só comentário tem alguém por trás. Voto continua sem nome nenhum.
    case when c.id is not null then coalesce(a.display_name, 'Usuário excluído') end,
    a.avatar_path,
    m.slug,
    m.name,
    case when n.kind = 'votes' then
      p.up_count - (select count(*) from public.votes v
                    where v.post_id = p.id and v.user_id = p.author_id and v.value = 1)::integer
    end,
    n.happened_at,
    n.happened_at > private.notifications_seen_at((select auth.uid()))
  from private.notifications_since((select auth.uid()), now() - interval '60 days') n
  join public.communities m on m.id = n.community_id
  left join public.posts p on p.id = n.post_id
  left join public.comments c on c.id = n.comment_id
  left join public.profiles a on a.id = c.author_id
  order by n.happened_at desc, n.comment_id
  limit 50
$$;

-- Excluir --------------------------------------------------------------------------------------------------

-- Para a pessoa saber antes quem fica com o quê.
create function public.my_succession()
returns table (community_name text, community_slug text, heir_name text)
language sql stable security definer
set search_path = ''
as $$
  select c.name, c.slug, h.display_name
  from public.community_members m
  join public.communities c on c.id = m.community_id
  left join public.profiles h on h.id = private.heir_of(c.id, m.user_id)
  where m.user_id = (select auth.uid()) and m.role = 'owner'
  order by c.name
$$;

create function public.delete_account(p_erase_content boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  community uuid;
  heir uuid;
  last_password bigint;
begin
  if me is null then
    raise sqlstate 'PT401' using message = 'Entre na sua conta para excluir.';
  end if;

  -- O site pede a senha, mas quem garante é o banco: o token diz quando ela foi digitada.
  -- Um computador esquecido aberto não basta para apagar a conta de alguém.
  select max((method ->> 'timestamp')::bigint) into last_password
  from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) as method;
  if coalesce(last_password, 0) < extract(epoch from now()) - 600 then
    raise sqlstate 'PT403' using message = 'Digite sua senha de novo para excluir a conta.';
  end if;

  for community in
    select community_id from public.community_members where user_id = me and role = 'owner'
  loop
    heir := private.heir_of(community, me);
    if heir is not null then
      perform private.hand_over(community, heir);
    end if;
  end loop;

  if p_erase_content then
    perform private.erase_content(me);
  end if;

  -- Comunidade só minha e sem nenhuma publicação não serve para mais ninguém.
  delete from public.communities c
  where exists (
      select 1 from public.community_members m
      where m.community_id = c.id and m.user_id = me and m.role = 'owner'
    )
    and private.heir_of(c.id, me) is null
    and not exists (select 1 from public.posts p where p.community_id = c.id);

  -- O registro de acessos do Supabase guarda o e-mail de quem entrou.
  delete from auth.audit_log_entries where payload ->> 'actor_id' = me::text;

  -- Leva junto, em cascata: sessões, perfil, participações e votos.
  delete from auth.users where id = me;
end;
$$;

create function private.erase_content(p_person uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- Nada mais a avaliar, e a cópia que a moderação guarda também é texto da pessoa.
  update public.reports set status = 'resolved', resolved_at = now()
  where status = 'open' and target_id in (
    select id from public.posts where author_id = p_person
    union all select id from public.comments where author_id = p_person);
  update public.moderation_actions set content_snapshot = null
  where content_snapshot is not null and target_id in (
    select id from public.posts where author_id = p_person
    union all select id from public.comments where author_id = p_person);

  -- Do nível mais fundo para o mais raso: apagar uma resposta pode liberar a de cima.
  for level in reverse 2..0 loop
    delete from public.comments c
    where c.author_id = p_person and c.depth = level
      and not exists (select 1 from public.comments r where r.parent_comment_id = c.id);
  end loop;
  -- Os que sobraram têm resposta de outra pessoa.
  update public.comments set body = '', deleted_at = coalesce(deleted_at, now())
  where author_id = p_person;

  -- O que a moderação escondeu também conta como conversa, porque ela ainda pode restaurar.
  delete from public.posts p
  where p.author_id = p_person
    and not exists (
      select 1 from public.comments c
      where c.post_id = p.id and c.author_id is distinct from p_person and c.deleted_at is null);

  -- As que sobraram têm conversa de outras pessoas: sai tudo, menos a conversa.
  delete from public.tier_items i using public.posts p where p.id = i.post_id and p.author_id = p_person;
  delete from public.tiers t using public.posts p where p.id = t.post_id and p.author_id = p_person;
  update public.posts set origin_id = null
  where origin_id in (select id from public.posts where author_id = p_person);
  update public.posts
  set type = 'text', title = 'Publicação excluída', body = '', origin_id = null, deleted_at = now(),
      image_path = null, image_width = null, image_height = null, image_alt = ''
  where author_id = p_person;
end;
$$;

revoke all on function
  private.heir_of(uuid, uuid), private.hand_over(uuid, uuid), private.adopt_community(),
  private.erase_content(uuid), private.notifications_since(uuid, timestamptz),
  public.my_notifications(), public.my_succession(), public.delete_account(boolean)
from public, anon, authenticated;

grant execute on function
  public.my_notifications(), public.my_succession(), public.delete_account(boolean)
to authenticated;
