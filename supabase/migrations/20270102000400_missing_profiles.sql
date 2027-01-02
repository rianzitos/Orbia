-- ORBIA · Toda conta tem um perfil
--
-- A conta (auth.users) e o perfil (public.profiles) são duas linhas. Se só o perfil some, a
-- pessoa ainda entra, mas não consegue publicar, comentar nem editar nada.

-- O mesmo cuidado que já existia no cadastro, agora também para quem ficou sem perfil.
create function private.create_profile(account auth.users)
returns void
language plpgsql
set search_path = ''
as $$
declare
  wanted text := lower(coalesce(account.raw_user_meta_data ->> 'username', ''));
  shown  text := btrim(coalesce(account.raw_user_meta_data ->> 'display_name', ''));
begin
  -- O formulário já valida isso; aqui é a rede de proteção para a conta nunca
  -- ficar sem perfil (nome inválido, ou dois cadastros no mesmo instante).
  if wanted !~ '^[a-z0-9_]{3,24}$'
     or exists (select 1 from public.profiles where username = wanted) then
    wanted := 'orbita_' || substr(replace(account.id::text, '-', ''), 1, 12);
  end if;

  insert into public.profiles (id, username, display_name, created_at)
  values (account.id, wanted, left(coalesce(nullif(shown, ''), wanted), 50),
          coalesce(account.created_at, now()));
end;
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.create_profile(new);
  return new;
end;
$$;

-- Quem está sem perfil hoje ganha um, com o nome que escolheu no cadastro. A foto, a descrição
-- e as participações estavam no perfil perdido e não voltam.
create function private.restore_profiles()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  account auth.users;
  restored integer := 0;
begin
  for account in
    select u.* from auth.users u
    where not exists (select 1 from public.profiles p where p.id = u.id)
    order by u.created_at
  loop
    perform private.create_profile(account);
    restored := restored + 1;
  end loop;
  return restored;
end;
$$;

select private.restore_profiles();

-- O site nunca apaga só o perfil, mas o painel do Supabase deixa: basta apagar a linha na
-- tabela. Quando é a conta que está sendo apagada, ela já não existe mais neste ponto.
create function private.keep_profile_of_account()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select 1 from auth.users where id = old.id) then
    raise exception 'Este perfil ainda tem uma conta. Exclua a conta, e o perfil vai junto.'
      using hint = 'No painel do Supabase, a conta fica em Authentication > Users.';
  end if;
  return null;
end;
$$;

create trigger profile_has_account
  after delete on public.profiles
  for each row execute function private.keep_profile_of_account();

revoke all on function
  private.create_profile(auth.users), private.restore_profiles(), private.keep_profile_of_account()
from public, anon, authenticated;
