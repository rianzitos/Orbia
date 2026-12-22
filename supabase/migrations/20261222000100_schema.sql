-- ORBIA · 1/5 · Tabelas
--
-- Aqui ficam só a estrutura e as regras que valem para qualquer pessoa
-- (tamanho de campo, unicidade, chaves). Quem pode ler ou escrever o quê
-- está em 3/5 (políticas).

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- Funções auxiliares moram fora do schema "public" para não virarem
-- endpoint da API: o PostgREST só publica o que está em "public".
create schema if not exists private;

-- unaccent() não é IMMUTABLE por padrão, e coluna gerada/índice exigem isso.
-- Fixar o dicionário torna o resultado previsível.
create function private.unaccent_immutable(value text)
returns text
language sql immutable strict parallel safe
set search_path = ''
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, value) $$;

-- "Várzea" e "varzea" precisam ser a mesma coisa na busca.
create function private.fold(value text)
returns text
language sql immutable strict parallel safe
set search_path = ''
as $$ select lower(private.unaccent_immutable(value)) $$;

create type public.post_type as enum ('text', 'image', 'tier_list');
create type public.community_role as enum ('owner', 'moderator', 'member');
create type public.report_target as enum ('post', 'comment');
create type public.report_reason as enum ('spam', 'harassment', 'hate', 'sensitive', 'off_rules', 'other');
create type public.report_status as enum ('open', 'resolved', 'dismissed');
create type public.moderation_action_type as enum ('remove', 'restore', 'dismiss_reports', 'set_role');
create type public.tier_color as enum ('signal', 'violet', 'iris', 'mist', 'steel', 'ink');

-- Perfis -------------------------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 50),
  avatar_path  text,
  bio          text not null default '' check (char_length(bio) <= 280),
  created_at   timestamptz not null default now()
);

-- Comunidades ----------------------------------------------------------------

create table public.communities (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique
               check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 32),
  name         text not null check (char_length(btrim(name)) between 3 and 40),
  description  text not null check (char_length(btrim(description)) between 10 and 300),
  rules        text not null default '' check (char_length(rules) <= 4000),
  creator_id   uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  -- Contadores mantidos por trigger: contar linhas a cada abertura do feed sairia caro.
  member_count integer not null default 0,
  post_count   integer not null default 0
);

create index communities_popular_idx on public.communities (member_count desc, id);
create index communities_search_idx on public.communities
  using gin (private.fold(name || ' ' || slug || ' ' || description) extensions.gin_trgm_ops);

create table public.community_members (
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  role         public.community_role not null default 'member',
  joined_at    timestamptz not null default now(),
  primary key (community_id, user_id)
);

create index community_members_user_idx on public.community_members (user_id);

-- Publicações ----------------------------------------------------------------

create table public.posts (
  id            uuid primary key default gen_random_uuid(),
  community_id  uuid not null references public.communities (id) on delete cascade,
  author_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  type          public.post_type not null,
  title         text not null check (char_length(btrim(title)) between 3 and 140),
  body          text not null default '' check (char_length(body) <= 20000),
  image_path    text,
  image_width   integer check (image_width > 0),
  image_height  integer check (image_height > 0),
  image_alt     text not null default '' check (char_length(image_alt) <= 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz,
  removed_at    timestamptz,
  up_count      integer not null default 0,
  down_count    integer not null default 0,
  comment_count integer not null default 0,
  score         integer generated always as (up_count - down_count) stored,
  hot_rank      double precision not null default 0,
  search        tsvector generated always as (
    setweight(to_tsvector('portuguese', private.unaccent_immutable(title)), 'A') ||
    setweight(to_tsvector('portuguese', private.unaccent_immutable(body)), 'B')
  ) stored,

  constraint text_needs_body check (type <> 'text' or char_length(btrim(body)) > 0),
  constraint image_needs_file check ((type = 'image') = (image_path is not null))
);

-- Um índice por ordenação do feed. O "id" no fim desempata a paginação.
create index posts_recent_idx on public.posts (created_at desc, id desc);
create index posts_hot_idx on public.posts (hot_rank desc, id desc);
create index posts_community_recent_idx on public.posts (community_id, created_at desc, id desc);
create index posts_community_hot_idx on public.posts (community_id, hot_rank desc, id desc);
create index posts_author_idx on public.posts (author_id, created_at desc);
create index posts_search_idx on public.posts using gin (search);
create index posts_title_idx on public.posts using gin (private.fold(title) extensions.gin_trgm_ops);

create table public.comments (
  id                uuid primary key default gen_random_uuid(),
  post_id           uuid not null references public.posts (id) on delete cascade,
  author_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  parent_comment_id uuid references public.comments (id) on delete cascade,
  -- 0 = comentário, 1 e 2 = respostas. Preenchido por trigger, com limite.
  depth             smallint not null default 0 check (depth between 0 and 2),
  body              text not null check (char_length(body) <= 5000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz,
  deleted_at        timestamptz, -- apagado por quem escreveu
  removed_at        timestamptz, -- removido pela moderação
  constraint body_or_tombstone check (
    char_length(btrim(body)) > 0 or deleted_at is not null or removed_at is not null
  )
);

create index comments_post_idx on public.comments (post_id, created_at);
create index comments_parent_idx on public.comments (parent_comment_id);
create index comments_author_idx on public.comments (author_id, created_at desc);

-- A chave primária composta é o que impede dois votos da mesma pessoa.
create table public.votes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  value      smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index votes_user_idx on public.votes (user_id);

-- Tier lists -----------------------------------------------------------------

create table public.tiers (
  id        uuid primary key default gen_random_uuid(),
  post_id   uuid not null references public.posts (id) on delete cascade,
  label     text not null check (char_length(btrim(label)) between 1 and 16),
  color_key public.tier_color not null default 'violet',
  position  smallint not null check (position >= 0),
  unique (post_id, position),
  unique (id, post_id)
);

create table public.tier_items (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts (id) on delete cascade,
  tier_id    uuid, -- nulo = item que ficou sem classificar
  label      text not null check (char_length(btrim(label)) between 1 and 40),
  image_path text,
  position   smallint not null check (position >= 0),
  -- Chave dupla: garante que o item só aponte para uma categoria da MESMA tier list.
  foreign key (tier_id, post_id) references public.tiers (id, post_id) on delete cascade
);

create index tier_items_post_idx on public.tier_items (post_id, tier_id, position);
create index tier_items_tier_idx on public.tier_items (tier_id, post_id);

-- Moderação --------------------------------------------------------------------

create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  community_id uuid not null references public.communities (id) on delete cascade,
  target_type  public.report_target not null,
  target_id    uuid not null,
  reason       public.report_reason not null,
  details      text not null default '' check (char_length(details) <= 500),
  status       public.report_status not null default 'open',
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  unique (reporter_id, target_type, target_id)
);

create index reports_queue_idx on public.reports (community_id, status, created_at);
create index reports_target_idx on public.reports (target_type, target_id);

create table public.moderation_actions (
  id               uuid primary key default gen_random_uuid(),
  community_id     uuid not null references public.communities (id) on delete cascade,
  moderator_id     uuid references public.profiles (id) on delete set null,
  target_type      text not null check (target_type in ('post', 'comment', 'member')),
  target_id        uuid not null,
  action           public.moderation_action_type not null,
  reason           text not null default '' check (char_length(reason) <= 500),
  -- Texto do conteúdo no momento da ação: permite auditar e restaurar.
  content_snapshot text,
  created_at       timestamptz not null default now()
);

create index moderation_actions_log_idx on public.moderation_actions (community_id, created_at desc);
create index moderation_actions_moderator_idx on public.moderation_actions (moderator_id);
