-- ============================================================================
-- Resolve the two advisor findings introduced by the previous two migrations.
--
--   INFO unindexed_foreign_keys       leadership_updated_by_fkey
--   WARN multiple_permissive_policies public.volunteers, authenticated, UPDATE
--
-- The remaining advisor output is either pre-existing and accepted, or not
-- actionable — see the note at the end of this file.
-- ============================================================================

-- ------------------------------------------------- 1. foreign key index ----
-- Every other FK in this schema carries its own index; updated_by was added
-- in admin_operations without one. Without it, deleting a user has to scan
-- public.leadership to enforce the ON DELETE SET NULL.
create index if not exists leadership_updated_by_idx
  on public.leadership (updated_by);

-- ------------------------------- 2. one UPDATE policy per role on volunteers --
-- An owner editing their profile and a membership manager reviewing it were
-- two permissive policies for the same role and action, so Postgres evaluated
-- both and OR'd them on every row. Collapsing them into one expression is
-- exactly equivalent — permissive policies are OR'd anyway — and halves the
-- work.
--
-- This does NOT let an owner approve themselves: the columns a non-staff user
-- may write are limited by the column grant, and guard_volunteer_review_fields
-- still rejects any change to status, is_mentor or the review fields from
-- someone who is not membership staff.
drop policy if exists "volunteers: owner updates own" on public.volunteers;
drop policy if exists "volunteers: membership staff updates" on public.volunteers;

create policy "volunteers: owner or membership staff updates"
  on public.volunteers for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select private.can_manage_members())
  )
  with check (
    (select auth.uid()) = user_id
    or (select private.can_manage_members())
  );

-- ============================================================================
-- Accepted, not fixed:
--
-- WARN authenticated_security_definer_function_executable (17 functions)
--   Every admin_* and my_* RPC is SECURITY DEFINER and callable by the
--   `authenticated` role. That is the point: PostgREST only exposes `public`,
--   so an RPC the dashboard calls has to live there and be executable, and
--   these functions exist precisely to reach columns no role is granted.
--
--   Holding EXECUTE is not sufficient to use any of them — each re-checks
--   private.is_staff(), can_manage_members(), can_manage_content() or
--   is_super_admin() in its own body before touching a row. Verified against
--   this database: a signed-in volunteer is refused by all of
--   admin_dashboard_stats, admin_list_members, admin_list_staff,
--   admin_recent_activity and admin_set_role; a content_manager is refused
--   member PII and member review; a membership_manager is refused content
--   writes; and neither manager can assign a staff role.
--
--   Moving them to a private schema, which is what the linter suggests, would
--   make them unreachable from the browser and break the dashboard.
--
-- INFO unused_index (8)
--   Indexes on a database with almost no traffic yet. Several were added
--   minutes ago. Re-check once the site has real usage rather than dropping
--   them now.
-- ============================================================================
