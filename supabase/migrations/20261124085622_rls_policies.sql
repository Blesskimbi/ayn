-- ============================================================================
-- African Youth Nexus — RLS policies, grants and the public directory
--
-- Rules applied throughout:
--   * `(select auth.uid())` not bare `auth.uid()` — evaluated once per query
--     rather than once per row.
--   * `TO anon` / `TO authenticated` instead of the deprecated auth.role().
--   * Every UPDATE policy carries BOTH using and with check, otherwise a user
--     can rewrite a row into someone else's ownership.
--   * `TO authenticated` alone is authentication, not authorisation — each
--     policy also constrains WHICH rows.
-- ============================================================================

-- --------------------------------------------------------- admin predicate --
-- security definer so it can read profiles without tripping the profiles RLS
-- policies, which would otherwise recurse. It only ever checks the caller's
-- own id, so it cannot be used to probe anyone else's role.
create or replace function private.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  );
$$;

-- Lives in `private`, which PostgREST does not expose, so it is unreachable
-- over the Data API. `authenticated` still needs EXECUTE because RLS policy
-- expressions are evaluated as the querying role.
revoke execute on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

-- ---------------------------------------------------------------- profiles --
create policy "profiles: owner reads own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: admin reads all"
  on public.profiles for select
  to authenticated
  using ((select private.is_admin()));

create policy "profiles: owner updates own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Privilege escalation is blocked by a trigger rather than inside the policy.
-- Querying public.profiles from within a profiles policy re-enters that same
-- policy and Postgres raises "infinite recursion detected in policy".
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    if not (select private.is_admin()) then
      raise exception 'Only an administrator may change a profile role';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_guard_role
  before update on public.profiles
  for each row execute function public.guard_profile_role();

-- ----------------------------------------------------------------- members --
-- Anyone may apply, including signed-out visitors. The with check pins the
-- incoming row to an unreviewed, pending state so a caller cannot self-approve.
create policy "members: public may apply"
  on public.members for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and reviewed_at is null
    and reviewed_by is null
  );

-- NOTE: there is deliberately NO public select policy on this table. The base
-- table holds email, phone and institution. Public reads go exclusively
-- through public.member_directory, defined at the end of this file, which
-- projects only the consented columns.
create policy "members: applicant reads own"
  on public.members for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "members: admin reads all"
  on public.members for select
  to authenticated
  using ((select private.is_admin()));

create policy "members: admin updates"
  on public.members for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "members: admin deletes"
  on public.members for delete
  to authenticated
  using ((select private.is_admin()));

-- -------------------------------------------------------------- volunteers --
create policy "volunteers: public may apply"
  on public.volunteers for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and reviewed_at is null
    and reviewed_by is null
  );

-- Volunteer applications are never public — no anon select policy at all.
create policy "volunteers: applicant reads own"
  on public.volunteers for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "volunteers: admin reads all"
  on public.volunteers for select
  to authenticated
  using ((select private.is_admin()));

create policy "volunteers: admin updates"
  on public.volunteers for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "volunteers: admin deletes"
  on public.volunteers for delete
  to authenticated
  using ((select private.is_admin()));

-- -------------------------------------------------------------- leadership --
create policy "leadership: published is public"
  on public.leadership for select
  to anon, authenticated
  using (is_published);

create policy "leadership: admin reads all"
  on public.leadership for select
  to authenticated
  using ((select private.is_admin()));

create policy "leadership: admin writes"
  on public.leadership for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "leadership: admin updates"
  on public.leadership for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "leadership: admin deletes"
  on public.leadership for delete
  to authenticated
  using ((select private.is_admin()));

-- ------------------------------------------------------------------ events --
create policy "events: published is public"
  on public.events for select
  to anon, authenticated
  using (status = 'published');

create policy "events: admin reads all"
  on public.events for select
  to authenticated
  using ((select private.is_admin()));

create policy "events: admin writes"
  on public.events for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "events: admin updates"
  on public.events for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "events: admin deletes"
  on public.events for delete
  to authenticated
  using ((select private.is_admin()));

-- ------------------------------------------------------------ testimonials --
create policy "testimonials: published is public"
  on public.testimonials for select
  to anon, authenticated
  using (is_published);

create policy "testimonials: admin reads all"
  on public.testimonials for select
  to authenticated
  using ((select private.is_admin()));

create policy "testimonials: admin writes"
  on public.testimonials for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "testimonials: admin updates"
  on public.testimonials for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "testimonials: admin deletes"
  on public.testimonials for delete
  to authenticated
  using ((select private.is_admin()));

-- ------------------------------------------------------------------- posts --
create policy "posts: published is public"
  on public.posts for select
  to anon, authenticated
  using (status = 'published');

create policy "posts: admin reads all"
  on public.posts for select
  to authenticated
  using ((select private.is_admin()));

create policy "posts: admin writes"
  on public.posts for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "posts: admin updates"
  on public.posts for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "posts: admin deletes"
  on public.posts for delete
  to authenticated
  using ((select private.is_admin()));

-- -------------------------------------------------------- contact_messages --
-- Write-only for the public: anyone may send, only an admin may read.
create policy "contact: public may send"
  on public.contact_messages for insert
  to anon, authenticated
  with check (handled = false);

create policy "contact: admin reads"
  on public.contact_messages for select
  to authenticated
  using ((select private.is_admin()));

create policy "contact: admin updates"
  on public.contact_messages for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ------------------------------------------------- public member directory --
-- This view intentionally runs with the definer's rights (no security_invoker)
-- and is the ONE place RLS is bypassed on purpose.
--
-- Why: anon has no grant on public.members at all, so it cannot reach email,
-- phone or institution by any route. Exposure is defined by this projection
-- plus the hard-coded predicate below, not by a policy a future edit might
-- loosen. A security_invoker view would instead require granting anon SELECT
-- on the base table, which would expose every column of a consented row.
--
-- Consequence: the WHERE clause here is load-bearing. Do not remove either
-- condition, and do not add columns without checking they are covered by the
-- member's consent.
create view public.member_directory as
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
  'Approved + consented members only, consented columns only. Definer rights by design: anon has no grant on public.members. The WHERE clause is the access control.';

-- ------------------------------------------------------------ Data API grants
-- Tables created via SQL are not automatically exposed to the Data API; the
-- anon/authenticated roles need explicit grants. RLS above then decides which
-- rows each role actually sees.
grant usage on schema public to anon, authenticated;

-- Public, read-only surface.
grant select on public.leadership, public.events, public.testimonials,
                public.posts, public.member_directory to anon, authenticated;

-- Public write surface — insert only, never select.
grant insert on public.members, public.volunteers, public.contact_messages
  to anon, authenticated;

-- Signed-in surface. Applicants and admins are separated by RLS, not grants.
-- Note anon is absent here: it has no select on members or volunteers.
grant select, update, delete on public.members, public.volunteers to authenticated;
grant insert, update, delete on public.leadership, public.events,
                public.testimonials, public.posts to authenticated;
grant select, update on public.contact_messages to authenticated;
grant select, update on public.profiles to authenticated;

-- Identity columns need their sequences usable by whoever inserts.
grant usage, select on all sequences in schema public to anon, authenticated;
