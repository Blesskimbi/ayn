-- ============================================================================
-- Tighten table privileges.
--
-- Found while testing RLS: a Supabase project ships with
--
--   alter default privileges in schema public
--     grant all on tables to anon, authenticated;
--
-- so every table created in `public` is born with SELECT, INSERT, UPDATE and
-- DELETE granted to both roles. The explicit grants written in 0002 were
-- therefore redundant, and the real privilege set was far wider than intended:
-- `anon` held DELETE on public.profiles, SELECT on public.volunteers, and so
-- on. Nothing actually leaked, because RLS has no matching policy for those
-- roles and returns zero rows — but that left RLS as the only thing standing
-- between the internet and the data, with no second line of defence.
--
-- This migration drops everything and re-grants the intended minimum, so that
-- grants and policies have to agree before a row is reachable.
-- ============================================================================

revoke all on all tables in schema public from anon, authenticated;

-- Column-level grants are tracked separately from table-level ones, so re-issue
-- them explicitly rather than assuming the revoke above left them intact.
revoke all (email, phone, institution, review_note, reviewed_by, reviewed_at, user_id)
  on public.members from anon, authenticated;

-- ------------------------------------------------------------ public reads --
grant select on public.leadership, public.events, public.testimonials,
                public.posts, public.member_directory
  to anon, authenticated;

-- public.members is reachable only through member_directory. The view is
-- security_invoker, so the caller needs SELECT on the columns it projects AND
-- on the two it filters by. Everything else stays ungranted.
grant select (id, full_name, country, field_of_study, bio, photo_path,
              created_at, status, consent_public)
  on public.members to anon, authenticated;

-- ----------------------------------------------------------- public writes --
-- Insert only: applications and contact messages are write-only for the public.
grant insert on public.members, public.volunteers, public.contact_messages
  to anon, authenticated;

-- ------------------------------------------------------- signed-in surface --
-- `anon` is deliberately absent from every grant below.
grant select, update, delete on public.volunteers to authenticated;
grant insert, update, delete on public.leadership, public.events,
                public.testimonials, public.posts to authenticated;
grant select, update on public.contact_messages to authenticated;
grant select, update on public.profiles to authenticated;

-- Admin reads of member PII go through public.admin_list_members(), which
-- checks is_admin() in its body — there is no table grant for those columns.

-- Identity columns need their sequences usable by whoever inserts.
grant usage, select on all sequences in schema public to anon, authenticated;

-- ============================================================================
-- NOT changed here, deliberately:
--
--   alter default privileges in schema public
--     revoke all on tables from anon, authenticated;
--
-- That would stop future tables inheriting the blanket grant, which is the
-- safer posture, but it changes project-wide behaviour: a table created later
-- through the dashboard would return 401/permission denied until granted
-- explicitly. Left for the owner to decide. Until it is applied, every new
-- migration that creates a table in `public` must revoke the inherited grant
-- itself.
-- ============================================================================
