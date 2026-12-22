-- ORBIA · 3/5 · Permissões
--
-- Duas camadas, e as duas precisam deixar passar:
--   GRANT  → quais comandos e COLUNAS cada papel pode usar;
--   POLICY → em quais LINHAS (Row Level Security).
--
-- Papéis do Supabase: "anon" é visitante, "authenticated" é quem fez login.
-- auth.uid() lê o id da pessoa de dentro do token assinado, então não dá para
-- fingir ser outra. O (select auth.uid()) faz o Postgres calcular uma vez por
-- consulta em vez de uma vez por linha.

-- Perguntas usadas nas políticas ----------------------------------------------------
-- SECURITY DEFINER evita recursão: a política de uma tabela consultaria outra
-- tabela, que consultaria a primeira de novo.

create function private.is_member(target_community uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.community_members
    where community_id = target_community and user_id = (select auth.uid())
  )
$$;

create function private.is_moderator(target_community uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.community_members
    where community_id = target_community
      and user_id = (select auth.uid())
      and role in ('owner', 'moderator')
  )
$$;

-- Zera tudo antes de liberar -----------------------------------------------------------
-- Alguns projetos Supabase liberam tabelas novas automaticamente. Sem este
-- REVOKE, a pessoa poderia editar colunas como up_count da própria publicação.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema private from public;

grant usage on schema public to anon, authenticated;
grant usage on schema private to anon, authenticated;
grant execute on function
  private.is_member(uuid), private.is_moderator(uuid),
  private.fold(text), private.unaccent_immutable(text),
  private.compute_hot_rank(integer, integer, integer, timestamptz)
to anon, authenticated;

alter table public.profiles           enable row level security;
alter table public.communities        enable row level security;
alter table public.community_members  enable row level security;
alter table public.posts              enable row level security;
alter table public.comments           enable row level security;
alter table public.votes              enable row level security;
alter table public.tiers              enable row level security;
alter table public.tier_items         enable row level security;
alter table public.reports            enable row level security;
alter table public.moderation_actions enable row level security;

-- Perfis: todo mundo lê, cada um edita o seu ----------------------------------------------

grant select on public.profiles to anon, authenticated;
grant update (username, display_name, bio, avatar_path) on public.profiles to authenticated;

create policy "perfis são públicos" on public.profiles
  for select to anon, authenticated using (true);

create policy "cada pessoa edita o próprio perfil" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and (avatar_path is null or avatar_path like (select auth.uid())::text || '/%')
  );

-- Comunidades: todas públicas -----------------------------------------------------------------

grant select on public.communities to anon, authenticated;
grant insert (id, slug, name, description, rules) on public.communities to authenticated;
grant update (name, description, rules) on public.communities to authenticated;

create policy "comunidades são públicas" on public.communities
  for select to anon, authenticated using (true);

create policy "quem tem conta cria comunidades" on public.communities
  for insert to authenticated with check (creator_id = (select auth.uid()));

create policy "a moderação edita a comunidade" on public.communities
  for update to authenticated
  using (private.is_moderator(id)) with check (private.is_moderator(id));

-- Participação: entrar e sair só por conta própria, sempre como "member" ----------------------------

grant select, delete on public.community_members to authenticated;
grant select on public.community_members to anon;
grant insert (community_id) on public.community_members to authenticated;

create policy "participantes são públicos" on public.community_members
  for select to anon, authenticated using (true);

create policy "cada pessoa entra por conta própria" on public.community_members
  for insert to authenticated
  with check (user_id = (select auth.uid()) and role = 'member');

-- A pessoa responsável não sai: a comunidade ficaria sem ninguém no comando.
create policy "cada pessoa sai por conta própria" on public.community_members
  for delete to authenticated
  using (user_id = (select auth.uid()) and role <> 'owner');

-- Publicações -----------------------------------------------------------------------------------------
-- author_id, contadores e removed_at ficam FORA do grant: nem chegam a ser aceitos.

grant select on public.posts to anon, authenticated;
grant insert (id, community_id, type, title, body, image_path, image_width, image_height, image_alt)
  on public.posts to authenticated;
grant update (title, body, image_alt) on public.posts to authenticated;
grant delete on public.posts to authenticated;

create policy "publicação no ar é pública" on public.posts
  for select to anon, authenticated
  using (
    removed_at is null
    or author_id = (select auth.uid())
    or private.is_moderator(community_id)
  );

-- Tier list só entra por save_tier_list(), que grava tudo ou nada.
create policy "participantes publicam texto e imagem" on public.posts
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and type <> 'tier_list'
    and private.is_member(community_id)
    and (image_path is null or image_path like (select auth.uid())::text || '/%')
  );

create policy "quem publicou edita" on public.posts
  for update to authenticated
  using (author_id = (select auth.uid()) and removed_at is null)
  with check (author_id = (select auth.uid()));

create policy "quem publicou apaga" on public.posts
  for delete to authenticated using (author_id = (select auth.uid()));

-- Comentários: quem enxerga a publicação enxerga a conversa -----------------------------------------------

grant select on public.comments to anon, authenticated;
grant insert (id, post_id, parent_comment_id, body) on public.comments to authenticated;
grant update (body) on public.comments to authenticated;

create policy "conversa segue a publicação" on public.comments
  for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));

create policy "quem tem conta comenta" on public.comments
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.posts p where p.id = post_id and p.removed_at is null)
  );

create policy "quem comentou edita" on public.comments
  for update to authenticated
  using (author_id = (select auth.uid()) and deleted_at is null and removed_at is null)
  with check (author_id = (select auth.uid()));

-- Votos: o voto de cada pessoa é privado, só a soma aparece ----------------------------------------------------

-- O visitante recebe o SELECT porque a view do feed consulta "meu voto"; como
-- nenhuma política abaixo cita "anon", para ele a tabela é sempre vazia.
grant select on public.votes to anon;
grant select, delete on public.votes to authenticated;
grant insert (post_id, value) on public.votes to authenticated;
grant update (value) on public.votes to authenticated;

create policy "cada pessoa vê o próprio voto" on public.votes
  for select to authenticated using (user_id = (select auth.uid()));

create policy "cada pessoa vota por si" on public.votes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.posts p where p.id = post_id and p.removed_at is null)
  );

create policy "cada pessoa muda o próprio voto" on public.votes
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "cada pessoa retira o próprio voto" on public.votes
  for delete to authenticated using (user_id = (select auth.uid()));

-- Tier lists: leitura segue a publicação; escrita só por save_tier_list() ------------------------------------------

grant select on public.tiers, public.tier_items to anon, authenticated;

create policy "categorias seguem a publicação" on public.tiers
  for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));

create policy "itens seguem a publicação" on public.tier_items
  for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));

-- Denúncias: só quem denunciou e a moderação enxergam ----------------------------------------------------------------

-- Sem reporter_id: a moderação avalia o conteúdo sem saber quem denunciou.
grant select (id, community_id, target_type, target_id, reason, details, status, created_at, resolved_at)
  on public.reports to authenticated;
grant insert (target_type, target_id, reason, details) on public.reports to authenticated;

create policy "denúncia é reservada" on public.reports
  for select to authenticated
  using (reporter_id = (select auth.uid()) or private.is_moderator(community_id));

create policy "quem tem conta denuncia" on public.reports
  for insert to authenticated with check (reporter_id = (select auth.uid()));

-- Registro de moderação: só leitura, só para a moderação ------------------------------------------------------------------

grant select on public.moderation_actions to authenticated;

create policy "a moderação lê o registro" on public.moderation_actions
  for select to authenticated using (private.is_moderator(community_id));
