-- ORBIA · Versões de tier list
--
-- Qualquer pessoa pode pegar a tier list de outra, classificar do seu jeito e publicar.
-- A versão lembra de onde veio, mas não depende da original: as imagens são copiadas
-- para a pasta de quem publica, e excluir a original só apaga a referência.

alter table public.posts
  add column origin_id uuid references public.posts (id) on delete set null,
  add constraint origin_is_for_tier_lists check (origin_id is null or type = 'tier_list');

-- Usado quando uma original é excluída. Quase nenhuma linha tem origem, então o índice
-- guarda só as que têm.
create index posts_origin_idx on public.posts (origin_id) where origin_id is not null;

-- origin_id não entra em nenhum GRANT de escrita: só save_tier_list() preenche.

-- O feed ganha a origem ----------------------------------------------------------------
-- Coluna nova só pode entrar no fim de uma view que já existe. Original fora do ar não
-- aparece nem para a moderação: o link levaria a uma página vazia para quase todo mundo.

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
  ) end                            as tiers,
  (
    select jsonb_build_object('id', o.id, 'author_name', w.display_name)
    from public.posts o
    join public.profiles w on w.id = o.author_id
    where o.id = p.origin_id and o.removed_at is null
  )                                as origin
from public.posts p
join public.communities c on c.id = p.community_id
join public.profiles a on a.id = p.author_id;

-- Publicar uma versão ---------------------------------------------------------------------
-- A mesma função de antes, com p_origin_id no fim. É preciso apagar a antiga: com outro
-- parâmetro, o Postgres criaria uma segunda função de mesmo nome. Quem ainda está com o
-- site antigo aberto continua publicando, porque o parâmetro novo é opcional.

drop function public.save_tier_list(uuid, uuid, text, text, jsonb, jsonb);

create function public.save_tier_list(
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

revoke all on function public.save_tier_list(uuid, uuid, text, text, jsonb, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.save_tier_list(uuid, uuid, text, text, jsonb, jsonb, uuid)
  to authenticated;

-- Copiar as imagens ------------------------------------------------------------------------
-- O Storage copia o arquivo por dentro, sem passar pelo navegador, mas antes confere se a
-- pessoa pode LER o original. Só libera imagem de tier list que ela já enxerga no site: o
-- "exists" passa pelas políticas de tier_items, que seguem as da publicação.
--
-- Cada imagem tem dois arquivos, "foto.webp" e "foto-sm.webp", e o item guarda o primeiro.

create index tier_items_image_idx on public.tier_items (image_path) where image_path is not null;

create policy "copia imagem de tier list que está no ar" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'post-images'
    and exists (
      select 1 from public.tier_items i
      where i.image_path = regexp_replace(name, '-sm(\.\w+)$', '\1')
    )
  );
