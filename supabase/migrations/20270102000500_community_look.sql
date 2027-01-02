-- ORBIA · A cara de cada comunidade: cor, banner e ícone
--
-- Tudo é opcional. Sem nada escolhido, o site tira a cor, o símbolo e o banner do endereço,
-- então uma comunidade nova já nasce diferente das outras.

create type public.community_color as enum
  ('red', 'orange', 'yellow', 'green', 'teal', 'blue', 'violet', 'pink');

alter table public.communities
  add column color public.community_color,  -- nulo: ninguém escolheu, vale a do endereço
  add column banner_path text,
  add column icon_path text,
  -- Só arquivo da pasta da própria comunidade. Sem isto, daria para usar a foto do perfil de
  -- alguém como ícone.
  add constraint banner_from_own_folder check (banner_path ~ ('^' || id || '/[\w-]+\.\w+$')),
  add constraint icon_from_own_folder check (icon_path ~ ('^' || id || '/[\w-]+\.\w+$'));

-- As imagens ficam fora do INSERT: a pasta só existe para quem modera, e ninguém modera uma
-- comunidade antes de ela nascer. O site cria, envia e depois atualiza.
grant insert (color), update (color, banner_path, icon_path) on public.communities to authenticated;

-- Arquivos ----------------------------------------------------------------------------------
-- <id da comunidade>/<uuid>.webp, e não a pasta de quem enviou: quem modera depois precisa
-- poder trocar, e excluir a própria conta não pode levar o banner da comunidade junto.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-images', 'community-images', true, 2097152,
        array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Compara como texto de propósito: uma pasta com nome que não é uuid daria erro na conversão,
-- e assim ela só não bate com nenhuma comunidade.
create function private.moderates_folder(p_file text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.community_members
    where user_id = (select auth.uid())
      and role in ('owner', 'moderator')
      and community_id::text = (storage.foldername(p_file))[1]
  )
$$;

revoke all on function private.moderates_folder(text) from public, anon, authenticated;
grant execute on function private.moderates_folder(text) to authenticated;

create policy "a moderação envia imagem da comunidade" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'community-images' and private.moderates_folder(name));

-- Necessária para apagar: o Storage localiza o arquivo antes de remover.
create policy "a moderação vê as imagens da comunidade" on storage.objects
  for select to authenticated
  using (bucket_id = 'community-images' and private.moderates_folder(name));

create policy "a moderação apaga imagem da comunidade" on storage.objects
  for delete to authenticated
  using (bucket_id = 'community-images' and private.moderates_folder(name));

-- O feed mostra a cor e o ícone -----------------------------------------------------------------
-- A mesma view de antes, com duas colunas no fim. Coluna nova de view só pode entrar no fim.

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
  p.deleted_at,
  c.color                          as community_color,
  c.icon_path                      as community_icon_path
from public.posts p
join public.communities c on c.id = p.community_id
left join public.profiles a on a.id = p.author_id;
