-- ============================================================================
-- Close the volunteer path that never asked for a membership.
--
-- What was wrong
-- --------------
-- 20261218120000 made volunteering a members-only act and enforced it inside
-- save_my_volunteer_profile(), which is the function the dashboard calls. The
-- table underneath kept the policy it was born with:
--
--   "volunteers: public may apply"  for insert  to anon, authenticated
--      with check (status = 'pending' and is_mentor = false
--                  and reviewed_at is null and reviewed_by is null
--                  and (user_id is null or user_id = auth.uid()))
--
-- and `anon` still held the INSERT grant. So the rule held for anyone using
-- the site and not for anyone willing to skip it: a POST to /rest/v1/volunteers
-- with the publishable key created a pending ambassador application with no
-- account, no membership and no fee. Review stood between that row and the
-- public directory, which is a queue to be spammed, not an access control.
--
-- The RPC is SECURITY DEFINER and bypasses RLS, so tightening the policy
-- changes nothing for the dashboard. It only removes the way around it.
--
-- What this does NOT change
-- -------------------------
--   * existing rows. Ambassadors who registered before membership had a fee
--     keep their profile, keep editing it under "volunteers: owner or
--     membership staff updates", and stay in the directory. This is an INSERT
--     policy: it governs who may create a profile, never who already has one.
--   * the contact form and every other public write path. Those keep their
--     anon grants; this touches two tables.
--   * admin review. Staff act through SECURITY DEFINER RPCs, which do not
--     consult RLS at all.
-- ============================================================================

begin;

-- ==========================================================================
-- 1. Volunteering starts from a paid membership
-- ==========================================================================
drop policy if exists "volunteers: public may apply" on public.volunteers;

-- private.is_paid_member() is approved AND payment verified, checked against
-- auth.uid() inside the function, so a caller cannot ask about anybody else.
-- Wrapped in `select` so it is evaluated once per statement rather than once
-- per row, and it reads public.members through members_user_unique.
create policy "volunteers: paid members may apply"
  on public.volunteers
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.is_paid_member())
    and status = 'pending'
    and is_mentor = false
    and reviewed_at is null
    and reviewed_by is null
  );

comment on policy "volunteers: paid members may apply" on public.volunteers is
  'Volunteering is open to official members only: the row must belong to the '
  'caller, and the caller must hold an approved membership with a verified '
  'registration fee. Anonymous applications are no longer accepted.';

-- The grant is the other half. A policy cannot refuse a role that was never
-- meant to reach the table, but a missing grant fails before RLS is consulted.
revoke insert on public.volunteers from anon;

-- ==========================================================================
-- 2. Tidy the matching grant on public.members
-- ==========================================================================
-- 20261218120000 replaced "members: public may apply" with an authenticated-
-- only policy, so anon inserts were already refused. The grant it used to
-- need survived. Remove it, so the two tables say the same thing twice.
revoke insert on public.members from anon;

commit;
