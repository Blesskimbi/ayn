-- ============================================================================
-- Collapse overlapping permissive SELECT policies.
--
-- `supabase db advisors --type performance` reported 7x
-- multiple_permissive_policies: every content table had two or three separate
-- permissive SELECT policies for `authenticated`, and Postgres has to evaluate
-- each one and OR the results on every row read.
--
-- Same access model, expressed as one policy per (table, role, action).
-- `anon` keeps its own narrower policy where it has read access at all.
-- ============================================================================

-- ------------------------------------------------------------------ events --
drop policy if exists "events: published is public" on public.events;
drop policy if exists "events: admin reads all" on public.events;

create policy "events: anon reads published"
  on public.events for select to anon
  using (status = 'published');

create policy "events: member reads published, admin reads all"
  on public.events for select to authenticated
  using (status = 'published' or (select private.is_admin()));

-- -------------------------------------------------------------- leadership --
drop policy if exists "leadership: published is public" on public.leadership;
drop policy if exists "leadership: admin reads all" on public.leadership;

create policy "leadership: anon reads published"
  on public.leadership for select to anon
  using (is_published);

create policy "leadership: member reads published, admin reads all"
  on public.leadership for select to authenticated
  using (is_published or (select private.is_admin()));

-- ------------------------------------------------------------ testimonials --
drop policy if exists "testimonials: published is public" on public.testimonials;
drop policy if exists "testimonials: admin reads all" on public.testimonials;

create policy "testimonials: anon reads published"
  on public.testimonials for select to anon
  using (is_published);

create policy "testimonials: member reads published, admin reads all"
  on public.testimonials for select to authenticated
  using (is_published or (select private.is_admin()));

-- ------------------------------------------------------------------- posts --
drop policy if exists "posts: published is public" on public.posts;
drop policy if exists "posts: admin reads all" on public.posts;

create policy "posts: anon reads published"
  on public.posts for select to anon
  using (status = 'published');

create policy "posts: member reads published, admin reads all"
  on public.posts for select to authenticated
  using (status = 'published' or (select private.is_admin()));

-- ----------------------------------------------------------------- members --
-- Three policies collapse into one. Column grants still keep email, phone and
-- institution unreachable regardless of which branch matches.
drop policy if exists "members: directory is public" on public.members;
drop policy if exists "members: applicant reads own" on public.members;
drop policy if exists "members: admin reads all" on public.members;

create policy "members: anon reads directory"
  on public.members for select to anon
  using (status = 'approved' and consent_public);

create policy "members: directory, own row, or admin"
  on public.members for select to authenticated
  using (
    (status = 'approved' and consent_public)
    or (select auth.uid()) = user_id
    or (select private.is_admin())
  );

-- -------------------------------------------------------------- volunteers --
drop policy if exists "volunteers: applicant reads own" on public.volunteers;
drop policy if exists "volunteers: admin reads all" on public.volunteers;

create policy "volunteers: own row or admin"
  on public.volunteers for select to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

-- ---------------------------------------------------------------- profiles --
drop policy if exists "profiles: owner reads own" on public.profiles;
drop policy if exists "profiles: admin reads all" on public.profiles;

create policy "profiles: own row or admin"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()));
