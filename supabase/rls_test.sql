-- ============================================================================
-- RLS / privilege verification for the AYN schema.
--
--   supabase db query --linked -f supabase/rls_test.sql -o json
--
-- Seeds throwaway rows, impersonates `anon` and `authenticated`, asserts the
-- access model, and rolls everything back. Nothing persists.
--
-- Each check records its own result so a single table comes back at the end;
-- the role is reset before each insert because the temp table belongs to the
-- session user, not to the impersonated role.
-- ============================================================================
begin;

create temp table rls_results (
  seq int generated always as identity,
  area text,
  check_name text,
  result text,
  detail text
) on commit drop;

insert into public.members (full_name, email, country, field_of_study, bio, status, consent_public)
values
  ('Consented Approved', 'consented@example.test', 'Ghana',   'Economics', 'visible', 'approved', true),
  ('Private Approved',   'private@example.test',   'Nigeria', 'Law',       'hidden',  'approved', false),
  ('Still Pending',      'pending@example.test',   'Kenya',   'Medicine',  'hidden',  'pending',  true);

insert into public.volunteers (full_name, email, country) values ('Vol Unteer', 'vol@example.test', 'Togo');
insert into public.contact_messages (name, email, message) values ('Sender', 's@example.test', 'hello');

-- ---------------------------------------------------------------------------
-- Directory visibility
-- ---------------------------------------------------------------------------
do $$
declare n int;
begin
  execute 'set local role anon';
  select count(*) into n from public.member_directory
   where full_name = 'Consented Approved';
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'directory shows consented+approved only',
          case when n = 1 then 'PASS' else 'FAIL' end,
          format('%s matching row(s), expected 1', n));
exception when others then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'directory shows consented+approved only', 'FAIL', sqlerrm);
end;
$$;

do $$
declare n int;
begin
  execute 'set local role anon';
  select count(*) into n from public.member_directory
   where full_name in ('Private Approved', 'Still Pending');
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'unconsented + pending stay hidden',
          case when n = 0 then 'PASS' else 'FAIL' end, format('%s row(s), expected 0', n));
exception when others then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'unconsented + pending stay hidden', 'FAIL', sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- Column-level protection of member PII
-- ---------------------------------------------------------------------------
do $$
begin
  execute 'set local role anon';
  perform email from public.members limit 1;
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'members.email unreadable', 'FAIL', 'email was readable');
exception when insufficient_privilege then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'members.email unreadable', 'PASS', 'permission denied as expected');
end;
$$;

do $$
begin
  execute 'set local role authenticated';
  perform email from public.members limit 1;
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('authenticated', 'members.email unreadable', 'FAIL', 'email was readable');
exception when insufficient_privilege then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('authenticated', 'members.email unreadable', 'PASS', 'permission denied as expected');
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables with no public read path
-- ---------------------------------------------------------------------------
-- volunteers exposes public columns to anon so volunteer_directory (a
-- security_invoker view) can resolve. email and motivation stay ungranted.
do $$
begin
  execute 'set local role anon';
  perform email from public.volunteers limit 1;
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'volunteers.email unreadable', 'FAIL', 'email was readable');
exception when insufficient_privilege then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'volunteers.email unreadable', 'PASS', 'permission denied as expected');
end;
$$;

do $$
begin
  execute 'set local role anon';
  perform motivation from public.volunteers limit 1;
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'volunteers.motivation unreadable', 'FAIL', 'motivation was readable');
exception when insufficient_privilege then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'volunteers.motivation unreadable', 'PASS', 'permission denied as expected');
end;
$$;

do $$
begin
  execute 'set local role anon';
  perform 1 from public.contact_messages limit 1;
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'contact_messages unreadable', 'FAIL', 'table was readable');
exception when insufficient_privilege then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'contact_messages unreadable', 'PASS', 'permission denied as expected');
end;
$$;

do $$
begin
  execute 'set local role anon';
  perform 1 from public.profiles limit 1;
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'profiles unreadable', 'FAIL', 'table was readable');
exception when insufficient_privilege then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'profiles unreadable', 'PASS', 'permission denied as expected');
end;
$$;

-- ---------------------------------------------------------------------------
-- Public write paths
--
-- Changed by 20261218120000_membership_tiers. Membership registration is no
-- longer one of them: official membership carries a fee and has to attach to
-- an account that can come back and see where its payment stands, so the
-- "members: public may apply" policy was replaced with one admitting only
-- `authenticated` inserting their own row. The free path anon used to take is
-- now /signup, which creates an account and costs nothing.
--
-- This test asserted the old rule and failed the first time the migration was
-- applied, which is the test doing its job. It now asserts the new one.
-- ---------------------------------------------------------------------------
do $$
begin
  execute 'set local role anon';
  insert into public.members (full_name, email, country, status)
  values ('New Applicant', 'new@example.test', 'Malawi', 'pending');
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'cannot register for paid membership', 'FAIL', 'insert was accepted');
exception when others then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'cannot register for paid membership', 'PASS', 'refused as expected');
end;
$$;

-- Volunteering used to be a public write path. 20261218140000 closed it: an
-- ambassador profile may only be created by a signed-in member whose fee has
-- been verified, so anon now holds no INSERT grant on public.volunteers at
-- all. The contact form is the public write path that remains.
do $$
begin
  execute 'set local role anon';
  insert into public.volunteers (full_name, email, country, status)
  values ('New Ambassador', 'newvol@example.test', 'Malawi', 'pending');
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'cannot apply to volunteer', 'FAIL', 'insert was accepted');
exception when others then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'cannot apply to volunteer', 'PASS', 'refused as expected');
end;
$$;

-- The grant above is the outer wall. This is the policy behind it, and the
-- distinction matters: a future edit could widen the policy back to "any
-- authenticated user" and the anon test would go on passing while free
-- accounts quietly became eligible to volunteer again. Assert the predicate
-- by name, the way the payment trigger is asserted below.
do $$
declare n int;
begin
  select count(*) into n
    from pg_policies
   where schemaname = 'public'
     and tablename = 'volunteers'
     and cmd = 'INSERT'
     and roles::text = '{authenticated}'
     and with_check like '%is_paid_member%';
  insert into rls_results (area, check_name, result, detail)
  values ('schema', 'volunteering requires a paid membership',
          case when n = 1 then 'PASS' else 'FAIL' end,
          n || ' matching insert policy, expected 1');
end;
$$;

-- A member may declare a payment but never confirm one. guard_member_payment_fields
-- is the second line behind the missing UPDATE grant; this checks it is armed.
do $$
declare n int;
begin
  select count(*) into n from pg_trigger
   where tgname = 'members_guard_payment_fields' and not tgisinternal;
  insert into rls_results (area, check_name, result, detail)
  values ('schema', 'payment fields guarded by trigger',
          case when n = 1 then 'PASS' else 'FAIL' end,
          n || ' trigger(s) found, expected 1');
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin RPCs refuse non-admins (no JWT here, so auth.uid() is null)
-- ---------------------------------------------------------------------------
do $$
declare n int;
begin
  execute 'set local role authenticated';
  select count(*) into n from public.admin_list_members(null);
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('authenticated', 'admin_list_members refuses non-admin', 'FAIL', format('returned %s rows', n));
exception when others then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('authenticated', 'admin_list_members refuses non-admin', 'PASS', sqlerrm);
end;
$$;

do $$
begin
  execute 'set local role authenticated';
  perform public.admin_review_member(1, 'approved', null);
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('authenticated', 'admin_review_member refuses non-admin', 'FAIL', 'call succeeded');
exception when others then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('authenticated', 'admin_review_member refuses non-admin', 'PASS', sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- Trigger functions must not be callable as RPCs
-- ---------------------------------------------------------------------------
do $$
begin
  execute 'set local role anon';
  perform public.handle_new_user();
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'handle_new_user not callable', 'FAIL', 'function executed');
exception when others then
  execute 'reset role';
  insert into rls_results (area, check_name, result, detail)
  values ('anon', 'handle_new_user not callable', 'PASS', sqlerrm);
end;
$$;

select area, check_name, result, detail from rls_results order by seq;

rollback;
