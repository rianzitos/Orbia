begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local client_min_messages = warning;

-- Começa do vazio, mesmo com os dados de exemplo carregados. Também volta no rollback.
truncate public.profiles, public.communities cascade;
delete from auth.users;

create schema tests;

create function tests.person(name text) returns uuid language plpgsql as $$
declare new_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data, aud, role, created_at)
  values (new_id, name || '@teste.dev', jsonb_build_object('username', name, 'display_name', initcap(name)),
          'authenticated', 'authenticated', now() - interval '30 days');
  return new_id;
end $$;

-- Deixa as contas sem perfil. O truncate não passa pela proteção contra apagar.
create function tests.lose_profiles() returns void language sql
as $$ truncate public.profiles cascade $$;

select plan(12);

create temp table people as
  select tests.person('ana') as ana, tests.person('bia') as bia;

-- Apagar ---------------------------------------------------------------------------------

select throws_like(
  $$ delete from public.profiles where username = 'ana' $$,
  '%ainda tem uma conta%',
  'não dá para apagar só o perfil');
select is((select count(*)::int from public.profiles), 2, 'os dois perfis continuam lá');

select lives_ok(
  $$ delete from auth.users where email = 'bia@teste.dev' $$,
  'apagar a conta continua funcionando');
select is_empty(
  $$ select 1 from public.profiles where username = 'bia' $$,
  'e o perfil vai junto com a conta');

-- Recuperar ------------------------------------------------------------------------------

select is(private.restore_profiles(), 0, 'com tudo em ordem, não mexe em nada');

select tests.lose_profiles();
select is(private.restore_profiles(), 1, 'a conta sem perfil ganha um');
select results_eq(
  $$ select p.id, p.username, p.display_name from public.profiles p $$,
  $$ select ana, 'ana'::text, 'Ana'::text from people $$,
  'com o nome escolhido no cadastro, na mesma conta');
select is(
  (select p.created_at from public.profiles p),
  (select u.created_at from auth.users u),
  'e a data em que a pessoa entrou');
select is(private.restore_profiles(), 0, 'rodar de novo não repete');

-- Enquanto a conta estava sem perfil, outra pessoa pegou o nome dela.
select tests.lose_profiles();
select tests.person('ana2');
update public.profiles set username = 'ana' where username = 'ana2';
select is(private.restore_profiles(), 1, 'recupera mesmo com o nome já ocupado');
select matches(
  (select username from public.profiles where id = (select ana from people)),
  '^orbita_[0-9a-f]{12}$',
  'e usa um nome provisório, sem tirar o de ninguém');

select is(
  (select count(*)::int from auth.users u left join public.profiles p on p.id = u.id where p.id is null),
  0, 'nenhuma conta fica sem perfil');

select * from finish();
rollback;
