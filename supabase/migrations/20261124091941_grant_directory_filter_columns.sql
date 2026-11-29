-- ============================================================================
-- Fix: anon could not read public.member_directory.
--
--   ERROR 42501: permission denied for table members
--
-- The view is security_invoker, so the caller needs SELECT on every column the
-- view touches — including the two in its WHERE clause. `status` and
-- `consent_public` were filtered on but never granted.
--
-- Granting them leaks nothing: the RLS policy already limits anon to rows
-- where status = 'approved' and consent_public is true, so both columns are
-- constant across every row anon can see. email, phone, institution,
-- review_note and reviewed_by remain ungranted.
-- ============================================================================

grant select (status, consent_public) on public.members to anon, authenticated;
