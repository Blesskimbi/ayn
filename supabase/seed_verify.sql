-- ============================================================================
-- Verify the seeded accounts actually work.
--
--   supabase db query --linked -o json -f supabase/seed_verify.sql
--
-- Impersonates roles and sets request.jwt.claims, which is what auth.uid()
-- reads, so the admin path is exercised the same way a real signed-in
-- request would exercise it. Read-only; rolls back.
-- ============================================================================
begin;

create temp table v (seq int generated always as identity, check_name text, result text, detail text)
  on commit drop;

-- 1. Every seeded password hash validates against the documented password.
insert into v (check_name, result, detail)
select 'password hashes valid',
       case when count(*) filter (where ok) = count(*) then 'PASS' else 'FAIL' end,
       format('%s of %s verify', count(*) filter (where ok), count(*))
from (
  select encrypted_password = extensions.crypt(current_setting('ayn.seed_password'), encrypted_password) as ok
  from auth.users where email like '%@ayn.test'
) t;

-- 2. Each account has an email identity, or password sign-in will not work.
insert into v (check_name, result, detail)
select 'email identities present',
       case when u.n = i.n then 'PASS' else 'FAIL' end,
       format('%s users, %s identities', u.n, i.n)
from (select count(*) n from auth.users where email like '%@ayn.test') u,
     (select count(*) n from auth.identities i join auth.users u on u.id = i.user_id
       where u.email like '%@ayn.test' and i.provider = 'email') i;

-- 3. Exactly one admin.
insert into v (check_name, result, detail)
select 'exactly one admin',
       case when count(*) = 1 then 'PASS' else 'FAIL' end,
       format('%s admin profile(s)', count(*))
from public.profiles where role = 'admin';

-- ---------------------------------------------------------------------------
-- As the admin, with a JWT the way PostgREST would present one
--
-- NOTE: do not call private.is_admin() directly here. `authenticated` has no
-- USAGE on the private schema, which is deliberate. RLS policy expressions are
-- evaluated with the table owner's privileges, so the policies can call it
-- even though a client never could. Testing through the policies is both the
-- real path and the only correct one.
-- ---------------------------------------------------------------------------
do $$
declare n int; has_email boolean; seen int;
begin
  -- Two rows the policy must discriminate between.
  insert into public.events (title, slug, status) values ('Seed probe published','seed-probe-pub','published');
  insert into public.events (title, slug, status) values ('Seed probe draft','seed-probe-draft','draft');

  execute 'set local role authenticated';
  execute $cfg$select set_config('request.jwt.claims',
          '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true)$cfg$;

  select count(*) into seen from public.events where slug like 'seed-probe-%';
  select count(*) into n from public.admin_list_members(null);
  select bool_and(email is not null) into has_email from public.admin_list_members(null);

  execute 'reset role';
  insert into v (check_name, result, detail)
  values ('admin: sees draft + published', case when seen = 2 then 'PASS' else 'FAIL' end,
          format('%s of 2 probe rows', seen)),
         ('admin: lists all members', case when n = 7 then 'PASS' else 'FAIL' end,
          format('%s rows, expected 7', n)),
         ('admin: can read member email', case when has_email then 'PASS' else 'FAIL' end,
          'email column populated');
exception when others then
  execute 'reset role';
  insert into v (check_name, result, detail) values ('admin path', 'FAIL', sqlerrm);
end;
$$;

-- As an ordinary member
-- ---------------------------------------------------------------------------
do $$
declare own int; seen int;
begin
  execute 'set local role authenticated';
  execute $cfg$select set_config('request.jwt.claims',
          '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated"}', true)$cfg$;

  -- A non-admin must see the published probe row but not the draft.
  select count(*) into seen from public.events where slug like 'seed-probe-%';
  -- user_id is not a granted column, so a client fetches its own row through
  -- the self-service RPC rather than filtering the table directly.
  select count(*) into own from public.my_member_application();

  execute 'reset role';
  insert into v (check_name, result, detail)
  values ('member: sees published only', case when seen = 1 then 'PASS' else 'FAIL' end,
          format('%s of 2 probe rows', seen)),
         ('member: sees own application', case when own = 1 then 'PASS' else 'FAIL' end,
          format('%s row(s)', own));
exception when others then
  execute 'reset role';
  insert into v (check_name, result, detail) values ('member path', 'FAIL', sqlerrm);
end;
$$;

do $$
declare n int;
begin
  execute 'set local role authenticated';
  execute $cfg$select set_config('request.jwt.claims',
          '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated"}', true)$cfg$;
  select count(*) into n from public.admin_list_members(null);
  execute 'reset role';
  insert into v (check_name, result, detail)
  values ('member: admin RPC refused', 'FAIL', format('returned %s rows', n));
exception when others then
  execute 'reset role';
  insert into v (check_name, result, detail)
  values ('member: admin RPC refused', 'PASS', sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- As the public
-- ---------------------------------------------------------------------------
do $$
declare n int; hidden int;
begin
  execute 'set local role anon';
  select count(*) into n from public.member_directory;
  select count(*) into hidden from public.member_directory
   where full_name in ('Yusuf Kamara', 'Chidi Nwosu', 'Fatima Bello');
  execute 'reset role';
  insert into v (check_name, result, detail)
  values ('anon: directory shows 4', case when n = 4 then 'PASS' else 'FAIL' end, format('%s row(s)', n)),
         ('anon: unconsented/pending hidden', case when hidden = 0 then 'PASS' else 'FAIL' end,
          format('%s leaked', hidden));
exception when others then
  execute 'reset role';
  insert into v (check_name, result, detail) values ('anon path', 'FAIL', sqlerrm);
end;
$$;

select check_name, result, detail from v order by seq;

rollback;
