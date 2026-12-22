-- ORBIA · 4/5 · Consultas e ações da aplicação
--
-- Cada função aqui vira um endpoint /rest/v1/rpc/<nome>.

-- Feed ---------------------------------------------------------------------------------
-- Uma linha pronta para virar uma entrada do feed. security_invoker = true faz a
-- view respeitar as políticas de quem consulta (sem isso, valeriam as do dono).

create view public.feed_posts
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
  a.display_name                   as author_name,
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
  ) end                            as tiers
from public.posts p
join public.communities c on c.id = p.community_id
join public.profiles a on a.id = p.author_id;

revoke all on public.feed_posts from anon, authenticated;
grant select on public.feed_posts to anon, authenticated;

-- Votar --------------------------------------------------------------------------------
-- 1, -1 ou 0 (retira). Repetir a chamada não muda nada: uma requisição reenviada por
-- falha de rede não conta duas vezes. Roda como a própria pessoa, então a RLS vale.

create function public.cast_vote(p_post_id uuid, p_value integer)
returns table (up_count integer, down_count integer, my_vote integer)
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise sqlstate 'PT401' using message = 'Entre na sua conta para votar.';
  end if;
  if p_value is null or p_value not in (-1, 0, 1) then
    raise sqlstate 'PT400' using message = 'Voto inválido.';
  end if;

  if p_value = 0 then
    delete from public.votes v where v.post_id = p_post_id and v.user_id = auth.uid();
  else
    insert into public.votes (post_id, value) values (p_post_id, p_value)
    on conflict (post_id, user_id) do update set value = excluded.value
    where votes.value <> excluded.value;
  end if;

  return query
    select p.up_count, p.down_count, p_value from public.posts p where p.id = p_post_id;
end;
$$;

-- Criar ou editar uma tier list -----------------------------------------------------------
-- Publicação, categorias e itens numa transação só. O id vem do navegador (um UUID
-- novo por rascunho): se a pessoa clicar duas vezes, a segunda chamada atualiza em
-- vez de duplicar.
--
-- p_tiers: [{ "label": "S", "color_key": "signal", "items": [{ "label": "...", "image_path": null }] }]
-- p_pool:  itens sem categoria, no mesmo formato de "items".

create function public.save_tier_list(
  p_id uuid,
  p_community_id uuid,
  p_title text,
  p_body text,
  p_tiers jsonb,
  p_pool jsonb default '[]'::jsonb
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
    insert into public.posts (id, community_id, author_id, type, title, body)
    values (p_id, p_community_id, me, 'tier_list', p_title, coalesce(p_body, ''));
  else
    if existing.author_id <> me or existing.type <> 'tier_list' or existing.removed_at is not null then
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

-- Apagar o próprio comentário ----------------------------------------------------------------
-- Com respostas, vira "comentário apagado" para a conversa não perder o fio.

create function public.delete_comment(p_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.comments
    where id = p_id and author_id = auth.uid() and removed_at is null and deleted_at is null
  ) then
    raise sqlstate 'PT403' using message = 'Você não pode apagar este comentário.';
  end if;

  if exists (select 1 from public.comments where parent_comment_id = p_id) then
    update public.comments set body = '', deleted_at = now() where id = p_id;
  else
    delete from public.comments where id = p_id;
  end if;
end;
$$;

-- Moderação -------------------------------------------------------------------------------------

create function private.community_of(p_type public.report_target, p_id uuid)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select case p_type
    when 'post' then (select community_id from public.posts where id = p_id)
    else (select p.community_id from public.comments c join public.posts p on p.id = c.post_id where c.id = p_id)
  end
$$;

-- Remover ou restaurar: muda o conteúdo, encerra as denúncias e registra quem fez,
-- tudo na mesma transação.
create function public.moderate_content(
  p_target_type public.report_target,
  p_target_id uuid,
  p_action public.moderation_action_type,
  p_reason text default ''
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  community uuid := private.community_of(p_target_type, p_target_id);
  snapshot text;
begin
  if community is null or not private.is_moderator(community) then
    raise sqlstate 'PT403' using message = 'Só a moderação da comunidade pode fazer isso.';
  end if;
  if p_action not in ('remove', 'restore', 'dismiss_reports') then
    raise sqlstate 'PT400' using message = 'Ação inválida.';
  end if;

  if p_target_type = 'post' then
    select title || E'\n\n' || body into snapshot from public.posts where id = p_target_id;
    if p_action = 'remove' then
      update public.posts set removed_at = now() where id = p_target_id and removed_at is null;
    elsif p_action = 'restore' then
      update public.posts set removed_at = null where id = p_target_id and removed_at is not null;
    end if;
  else
    select body into snapshot from public.comments where id = p_target_id;
    if p_action = 'remove' then
      -- O texto sai da tabela pública e fica guardado só no registro da moderação.
      update public.comments set body = '', removed_at = now()
      where id = p_target_id and removed_at is null and deleted_at is null;
    elsif p_action = 'restore' then
      select a.content_snapshot into snapshot
      from public.moderation_actions a
      where a.target_type = 'comment' and a.target_id = p_target_id and a.action = 'remove'
      order by a.created_at desc limit 1;
      update public.comments set body = snapshot, removed_at = null
      where id = p_target_id and removed_at is not null and snapshot is not null;
    end if;
  end if;

  -- Nada mudou (já estava removido, por exemplo): não registra ação repetida.
  if p_action <> 'dismiss_reports' and not found then
    return;
  end if;

  if p_action <> 'restore' then
    update public.reports
    set status = case when p_action = 'remove' then 'resolved' else 'dismissed' end::public.report_status,
        resolved_at = now()
    where target_type = p_target_type and target_id = p_target_id and status = 'open';
  end if;

  insert into public.moderation_actions
    (community_id, moderator_id, target_type, target_id, action, reason, content_snapshot)
  values
    (community, auth.uid(), p_target_type::text, p_target_id, p_action, left(coalesce(p_reason, ''), 500), snapshot);
end;
$$;

-- Promover ou rebaixar moderadores: só a pessoa responsável pela comunidade.
create function public.set_member_role(p_community_id uuid, p_user_id uuid, p_role public.community_role)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.community_members
    where community_id = p_community_id and user_id = auth.uid() and role = 'owner'
  ) then
    raise sqlstate 'PT403' using message = 'Só a pessoa responsável pela comunidade define a moderação.';
  end if;
  if p_role = 'owner' or p_user_id = auth.uid() then
    raise sqlstate 'PT400' using message = 'Este papel não pode ser alterado por aqui.';
  end if;

  update public.community_members set role = p_role
  where community_id = p_community_id and user_id = p_user_id and role <> p_role;

  if found then
    insert into public.moderation_actions (community_id, moderator_id, target_type, target_id, action, reason)
    values (p_community_id, auth.uid(), 'member', p_user_id, 'set_role', p_role::text);
  end if;
end;
$$;

-- Fila: uma linha por conteúdo denunciado, não por denúncia. Roda como quem chama,
-- então a política de "reports" já devolve vazio para quem não modera.
create function public.moderation_queue(p_community_id uuid)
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
  join public.profiles a on a.id = coalesce(p.author_id, c.author_id)
  where r.community_id = p_community_id
    and r.status = 'open'
    and private.is_moderator(p_community_id)
  group by r.target_type, r.target_id, p.id, c.post_id, p.title, cp.title, p.body, c.body, a.username
  order by count(*) desc, min(r.created_at)
$$;

-- Busca ----------------------------------------------------------------------------------------------
-- Publicações: busca textual em português (entende "receitas" ao procurar "receita"),
-- com um segundo caminho por trecho do título ("tecl" encontra "Teclado").

create function private.like_pattern(value text)
returns text
language sql immutable strict parallel safe
set search_path = ''
as $$
  select '%' || replace(replace(replace(private.fold(btrim(value)), '\', '\\'), '%', '\%'), '_', '\_') || '%'
$$;

create function public.search_posts(p_query text, p_limit integer default 20, p_offset integer default 0)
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
    and (f.search @@ q.ts or private.fold(f.title) like q.pattern)
  order by ts_rank(f.search, q.ts) desc, f.created_at desc, f.id
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
$$;

create function public.search_communities(p_query text, p_limit integer default 8)
returns setof public.communities
language sql stable
set search_path = ''
as $$
  select c.*
  from public.communities c
  where char_length(btrim(p_query)) >= 2
    and private.fold(c.name || ' ' || c.slug || ' ' || c.description) like private.like_pattern(p_query)
  order by (private.fold(c.name) like private.like_pattern(p_query)) desc, c.member_count desc, c.id
  limit least(greatest(p_limit, 1), 50)
$$;

-- Quem pode chamar o quê --------------------------------------------------------------------------------

revoke all on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.search_posts(text, integer, integer),
  public.search_communities(text, integer)
to anon, authenticated;

grant execute on function
  public.cast_vote(uuid, integer),
  public.save_tier_list(uuid, uuid, text, text, jsonb, jsonb),
  public.delete_comment(uuid),
  public.moderate_content(public.report_target, uuid, public.moderation_action_type, text),
  public.set_member_role(uuid, uuid, public.community_role),
  public.moderation_queue(uuid)
to authenticated;

revoke all on function private.like_pattern(text), private.community_of(public.report_target, uuid) from public;
grant execute on function private.like_pattern(text) to anon, authenticated;
