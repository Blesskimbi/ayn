-- ============================================================================
-- Remove "members: owner updates own", added an hour earlier by
-- 20261218120000_membership_tiers.
--
-- Why it was added
-- ----------------
-- Defence in depth: if some future code path ever updated public.members
-- directly rather than through save_my_membership() or
-- submit_my_membership_payment(), a policy pinning the write to auth.uid()
-- would be the thing standing behind it.
--
-- Why it goes
-- -----------
-- It cannot be reached, so it defends nothing:
--
--   * `authenticated` holds no UPDATE grant on public.members at all.
--     20261124092325_tighten_table_grants revoked everything and re-granted
--     only INSERT plus a narrow column SELECT. PostgREST refuses the statement
--     on privileges before RLS is ever consulted.
--   * Both write paths are SECURITY DEFINER functions, which run as the
--     function owner and bypass RLS entirely. Neither consults this policy.
--
-- And it has a measurable cost. `public.members` now carried two permissive
-- UPDATE policies for `authenticated`, so Postgres evaluates both on every
-- matching row, which `supabase db advisors --type performance` flags as
-- multiple_permissive_policies. That check was clean before this migration's
-- predecessor and is clean again after it.
--
-- The invariant it was meant to express has not been dropped. It lives in
-- guard_member_payment_fields, a BEFORE UPDATE trigger, which, unlike a
-- policy, also governs writes arriving through a definer function, which is
-- exactly where the real traffic is.
-- ============================================================================

drop policy if exists "members: owner updates own" on public.members;

do $$
declare
  n int;
begin
  select count(*) into n
    from pg_policies
   where schemaname = 'public'
     and tablename = 'members'
     and cmd = 'UPDATE';

  if n <> 1 then
    raise exception 'expected exactly 1 UPDATE policy on public.members, found %', n;
  end if;

  raise notice 'public.members UPDATE policies: % (admin only, as before)', n;
end $$;
