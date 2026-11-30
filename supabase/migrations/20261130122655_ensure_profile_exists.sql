-- ============================================================================
-- Repair and prevent accounts that have no profile row.
--
-- Found while auditing the live project: one confirmed account
-- (created 2026-11-29) existed in auth.users with no matching
-- public.profiles row, while the accounts created before and after it both
-- had one. The on_auth_user_created trigger is attached and enabled, so this
-- was a single miss rather than a standing breakage — but the effect is bad
-- and silent.
--
-- public.profiles is the only source of truth for authorisation, so an
-- account without one is signed in with no role at all: not staff, not a
-- volunteer, no name in the header, and impossible to promote from the
-- dashboard because admin_list_staff joins profiles. Nothing in the app
-- reports it; the person simply finds the site half-working.
--
-- Two changes:
--   1. backfill every existing orphan
--   2. a self-healing RPC the client calls when it finds itself signed in
--      with no profile, so a future miss repairs itself on next load rather
--      than needing someone to notice
-- ============================================================================

-- ------------------------------------------------------------- 1. backfill --
insert into public.profiles (id, email, full_name)
select u.id, u.email, nullif(u.raw_user_meta_data ->> 'full_name', '')
  from auth.users u
  left join public.profiles p on p.id = u.id
 where p.id is null
on conflict (id) do nothing;

-- --------------------------------------------------------- 2. self-healing --
-- Deliberately takes no arguments. The row is keyed to auth.uid() and `role`
-- is never set here, so it takes the column default ('volunteer') — there is
-- no path through this function that grants anybody a role of their choosing.
-- Existing rows are left untouched, so it cannot be used to reset a role
-- either.
create or replace function public.ensure_my_profile()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare result public.profiles;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign-in required';
  end if;

  insert into public.profiles (id, email, full_name)
  select u.id, u.email, nullif(u.raw_user_meta_data ->> 'full_name', '')
    from auth.users u
   where u.id = (select auth.uid())
  on conflict (id) do nothing;

  select * into result from public.profiles p where p.id = (select auth.uid());
  return result;
end;
$$;

revoke execute on function public.ensure_my_profile() from public, anon;
grant execute on function public.ensure_my_profile() to authenticated;

-- A profile per account is an invariant, not a hope. This makes a recurrence
-- visible to `select * from public.accounts_without_profile` rather than
-- waiting for someone to report a broken login.
create or replace view public.accounts_without_profile
with (security_invoker = true)
as
  select u.id, u.email, u.created_at
    from auth.users u
    left join public.profiles p on p.id = u.id
   where p.id is null;

comment on view public.accounts_without_profile is
  'Should always be empty. A row here is an account that can sign in but has no role, because the on_auth_user_created trigger did not fire.';

-- security_invoker, and no grant to anon or authenticated: this view reads
-- auth.users, so only the service role and the dashboard can see it.
revoke all on public.accounts_without_profile from anon, authenticated;
