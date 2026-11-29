-- ============================================================================
-- African Youth Nexus — resolve the findings from `supabase db advisors`
--
-- Five findings on the first push:
--   ERROR security_definer_view            public.member_directory
--   WARN  anon/authenticated can execute   public.handle_new_user()
--   WARN  anon/authenticated can execute   public.guard_profile_role()
--
-- 1) Trigger functions were never meant to be RPC endpoints.
-- 2) The directory view is rebuilt as security_invoker, with column-level
--    grants doing the work the definer view was doing.
-- 3) Admin access to member PII moves to two audited definer functions that
--    check is_admin() internally, instead of a blanket table grant.
-- ============================================================================

-- ------------------------------------------- 1. trigger functions are not API
-- Postgres grants EXECUTE to PUBLIC on every new function, so each of these
-- was reachable at /rest/v1/rpc/<name>. Triggers fire regardless of whether
-- the statement issuer holds EXECUTE, so revoking costs nothing.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.guard_profile_role() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;

-- --------------------------------- 2. directory view becomes security_invoker
-- Previously this view ran with definer rights so that `anon` could read it
-- without any grant on public.members. That works, but it silently bypasses
-- RLS, which the linter flags as an ERROR and which is genuinely fragile: the
-- view's WHERE clause was the only thing standing between anon and every
-- column of the table.
--
-- The replacement puts the row filter back in RLS and the column filter in
-- GRANT, so neither one alone is load-bearing.
drop view if exists public.member_directory;

create view public.member_directory
with (security_invoker = true)
as
  select
    m.id,
    m.full_name,
    m.country,
    m.field_of_study,
    m.bio,
    m.photo_path,
    m.created_at
  from public.members m
  where m.status = 'approved'
    and m.consent_public;

comment on view public.member_directory is
  'Approved + consented members. security_invoker keeps members RLS in force; column grants keep email/phone unreachable.';

-- Rows: only approved and consented ones are visible to the public.
create policy "members: directory is public"
  on public.members for select
  to anon, authenticated
  using (status = 'approved' and consent_public);

-- Columns: email, phone, institution, review notes and reviewer are not
-- granted to anyone. A blanket `grant select` would have exposed every column
-- of a consented row to any signed-in visitor.
revoke select, update, delete on public.members from anon, authenticated;

grant select (id, full_name, country, field_of_study, bio, photo_path, created_at)
  on public.members to anon, authenticated;

-- ------------------------------------------- 3. admin access to member PII --
-- Admins genuinely need email and phone to review an application, but column
-- grants are per-role and admins share the `authenticated` role with everyone
-- else. These two functions are the only route to those columns; each checks
-- is_admin() itself, so holding EXECUTE is not sufficient to use them.

create or replace function public.admin_list_members(p_status text default null)
returns table (
  id bigint,
  full_name text,
  email text,
  country text,
  phone text,
  institution text,
  field_of_study text,
  bio text,
  interests text[],
  consent_public boolean,
  status text,
  photo_path text,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Administrator access required';
  end if;

  return query
    select m.id, m.full_name, m.email, m.country, m.phone, m.institution,
           m.field_of_study, m.bio, m.interests, m.consent_public, m.status,
           m.photo_path, m.review_note, m.reviewed_at, m.created_at
    from public.members m
    where p_status is null or m.status = p_status
    order by m.created_at desc;
end;
$$;

create or replace function public.admin_review_member(
  p_id bigint,
  p_status text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Administrator access required';
  end if;

  if p_status not in ('pending', 'approved', 'rejected') then
    raise exception 'Invalid status: %', p_status;
  end if;

  update public.members
     set status      = p_status,
         review_note = coalesce(p_note, review_note),
         reviewed_at = now(),
         reviewed_by = (select auth.uid())
   where id = p_id;
end;
$$;

-- Signed-in only, and the body still gates on is_admin().
revoke execute on function public.admin_list_members(text) from public, anon;
revoke execute on function public.admin_review_member(bigint, text, text) from public, anon;
grant execute on function public.admin_list_members(text) to authenticated;
grant execute on function public.admin_review_member(bigint, text, text) to authenticated;

-- --------------------------------------------------- volunteers / messages --
-- These have no public read path at all, so RLS alone is sufficient and the
-- blanket grant stays: a non-admin simply matches zero rows.
-- (public.volunteers and public.contact_messages are unchanged.)
