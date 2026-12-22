-- ORBIA · 2/5 · Triggers
--
-- Tudo que precisa acontecer "junto" com uma escrita e não pode depender do
-- navegador: criar o perfil, manter contadores, calcular a popularidade,
-- limitar a profundidade das respostas e frear abuso.
--
-- SECURITY DEFINER = a função roda com os poderes de quem a criou, não de quem
-- disparou. É o que permite ao trigger mexer em colunas que a pessoa não pode
-- tocar. Por isso todas fixam search_path = '' e usam nomes completos.

-- Conta nova ganha um perfil ---------------------------------------------------

create function private.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  wanted text := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
  shown  text := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
begin
  -- O formulário já valida isso; aqui é a rede de proteção para a conta nunca
  -- ficar sem perfil (nome inválido, ou dois cadastros no mesmo instante).
  if wanted !~ '^[a-z0-9_]{3,24}$'
     or exists (select 1 from public.profiles where username = wanted) then
    wanted := 'orbita_' || substr(replace(new.id::text, '-', ''), 1, 12);
  end if;

  insert into public.profiles (id, username, display_name)
  values (new.id, wanted, left(coalesce(nullif(shown, ''), wanted), 50));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Quem cria a comunidade já entra como responsável -----------------------------

create function private.add_community_owner()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.creator_id is not null then
    insert into public.community_members (community_id, user_id, role)
    values (new.id, new.creator_id, 'owner');
  end if;
  return new;
end;
$$;

create trigger community_owner
  after insert on public.communities
  for each row execute function private.add_community_owner();

create function private.sync_member_count()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.communities set member_count = member_count + 1 where id = new.community_id;
  else
    update public.communities set member_count = member_count - 1 where id = old.community_id;
  end if;
  return null;
end;
$$;

create trigger member_count
  after insert or delete on public.community_members
  for each row execute function private.sync_member_count();

-- Publicações: popularidade, data de edição e contagem ---------------------------

-- Critério de "Populares":
--   engajamento = saldo de votos + metade do número de comentários
--   popularidade = log10(engajamento) + idade em blocos de 12h30
-- O logaritmo faz os 10 primeiros votos pesarem tanto quanto os 90 seguintes, e
-- cada 12h30 de "juventude" valem o mesmo que 10x mais engajamento.
create function private.compute_hot_rank(up integer, down integer, comments integer, born timestamptz)
returns double precision
language sql immutable parallel safe
set search_path = ''
as $$
  select sign(e) * log(greatest(abs(e), 1))::double precision
         + extract(epoch from (born - timestamptz '2026-01-01 00:00:00+00'))::double precision / 45000
  from (select (up - down) + comments * 0.5 as e) as engagement
$$;

create function private.before_post_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.hot_rank := private.compute_hot_rank(new.up_count, new.down_count, new.comment_count, new.created_at);
  if tg_op = 'UPDATE'
     and (new.title, new.body, new.image_alt) is distinct from (old.title, old.body, old.image_alt) then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger post_write
  before insert or update on public.posts
  for each row execute function private.before_post_write();

create function private.sync_post_count()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  counted_before integer := case when tg_op <> 'INSERT' and old.removed_at is null then 1 else 0 end;
  counted_after integer := case when tg_op <> 'DELETE' and new.removed_at is null then 1 else 0 end;
begin
  if counted_after <> counted_before then
    update public.communities set post_count = post_count + (counted_after - counted_before)
    where id = coalesce(new.community_id, old.community_id);
  end if;
  return null;
end;
$$;

create trigger post_count
  after insert or delete or update of removed_at on public.posts
  for each row execute function private.sync_post_count();

-- Votos: a pontuação sai daqui, nunca do navegador -------------------------------

create function private.sync_vote_counts()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  old_value integer := case when tg_op = 'INSERT' then 0 else old.value end;
  new_value integer := case when tg_op = 'DELETE' then 0 else new.value end;
begin
  update public.posts set
    up_count   = up_count   + (new_value =  1)::integer - (old_value =  1)::integer,
    down_count = down_count + (new_value = -1)::integer - (old_value = -1)::integer
  where id = coalesce(new.post_id, old.post_id);
  return null;
end;
$$;

create trigger vote_counts
  after insert or update of value or delete on public.votes
  for each row execute function private.sync_vote_counts();

-- Comentários: profundidade, edição e contagem --------------------------------------

create function private.before_comment_write()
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

create trigger comment_write
  before insert or update on public.comments
  for each row execute function private.before_comment_write();

create function private.sync_comment_count()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  counted_before integer := case when tg_op <> 'INSERT' and old.deleted_at is null and old.removed_at is null then 1 else 0 end;
  counted_after integer := case when tg_op <> 'DELETE' and new.deleted_at is null and new.removed_at is null then 1 else 0 end;
begin
  if counted_after <> counted_before then
    update public.posts set comment_count = comment_count + (counted_after - counted_before)
    where id = coalesce(new.post_id, old.post_id);
  end if;
  return null;
end;
$$;

create trigger comment_count
  after insert or delete or update of deleted_at, removed_at on public.comments
  for each row execute function private.sync_comment_count();

-- Denúncias: a comunidade vem do alvo, não de quem denuncia ------------------------

create function private.before_report_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.target_type = 'post' then
    select p.community_id into new.community_id
    from public.posts p where p.id = new.target_id and p.removed_at is null;
  else
    select p.community_id into new.community_id
    from public.comments c join public.posts p on p.id = c.post_id
    where c.id = new.target_id and c.removed_at is null and c.deleted_at is null and p.removed_at is null;
  end if;

  if new.community_id is null then
    raise sqlstate 'PT404' using message = 'Este conteúdo já não está mais no ar.';
  end if;
  return new;
end;
$$;

create trigger report_target
  before insert on public.reports
  for each row execute function private.before_report_insert();

-- Se quem publicou apagar o conteúdo, a denúncia não fica presa na fila.
create function private.close_orphan_reports()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.reports set status = 'resolved', resolved_at = now()
  where target_type = tg_argv[0]::public.report_target and target_id = old.id and status = 'open';
  return null;
end;
$$;

create trigger close_reports after delete on public.posts
  for each row execute function private.close_orphan_reports('post');
create trigger close_reports after delete on public.comments
  for each row execute function private.close_orphan_reports('comment');

-- Limite de frequência ------------------------------------------------------------------
-- Uso: enforce_rate_limit('coluna_do_autor', 'máximo', 'janela').

create function private.enforce_rate_limit()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  recent integer;
begin
  -- Sem sessão (migrations, seed) não há o que limitar.
  if auth.uid() is null then
    return new;
  end if;

  execute format('select count(*) from %I.%I where %I = $1 and created_at > now() - $2::interval',
                 tg_table_schema, tg_table_name, tg_argv[0])
    into recent using auth.uid(), tg_argv[2];

  if recent >= tg_argv[1]::integer then
    raise sqlstate 'PT429' using
      message = 'Você fez isso muitas vezes em pouco tempo. Espere alguns minutos e tente de novo.';
  end if;
  return new;
end;
$$;

create trigger rate_limit before insert on public.communities
  for each row execute function private.enforce_rate_limit('creator_id', '5', '1 day');
create trigger rate_limit before insert on public.posts
  for each row execute function private.enforce_rate_limit('author_id', '10', '10 minutes');
create trigger rate_limit before insert on public.comments
  for each row execute function private.enforce_rate_limit('author_id', '30', '10 minutes');
create trigger rate_limit before insert on public.reports
  for each row execute function private.enforce_rate_limit('reporter_id', '20', '1 hour');
