-- ============================================================================
-- Role-based access control for the administration area.
--
-- Until now authorisation was binary: private.is_admin() was true for
-- role = 'admin' and false for everyone else, and every admin policy and RPC
-- called it. This splits that into four staff roles with real separation:
--
--   super_admin         everything, and the only role that may grant roles
--   admin               every operational section, but cannot grant roles
--   content_manager     events, posts, testimonials, leadership, moderation
--   membership_manager  member and volunteer applications, contact messages
--
-- The non-staff roles (member, volunteer, mentor) are unchanged.
--
-- Approach: private.is_admin() keeps its name and its meaning widens only to
-- include super_admin, so every existing policy keeps working untouched. The
-- narrower sections then move to the two new predicates. Nothing is granted
-- by renaming.
-- ============================================================================

-- ------------------------------------------------------------- role values --
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in (
    'member', 'volunteer', 'mentor',
    'membership_manager', 'content_manager', 'admin', 'super_admin'
  ));

comment on column public.profiles.role is
  'Authorisation role. Staff roles are membership_manager, content_manager, admin, super_admin. Only super_admin may assign any of them. Never read this from user_metadata.';

-- --------------------------------------------------------------- predicates --
-- All four are security definer so they can read public.profiles without
-- re-entering its own RLS policy (which would recurse). Each only ever looks
-- at the caller's own row, so none can be used to probe anyone else's role.

create or replace function private.has_role(p_roles text[])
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
      and p.role = any(p_roles)
  );
$$;

-- Widened to include super_admin. Every pre-existing policy and RPC that
-- calls is_admin() therefore now also admits a super admin, and admits
-- nobody else new.
create or replace function private.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select private.has_role(array['admin', 'super_admin']));
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select private.has_role(array['super_admin']));
$$;

create or replace function private.can_manage_members()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select private.has_role(array['membership_manager', 'admin', 'super_admin']));
$$;

create or replace function private.can_manage_content()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select private.has_role(array['content_manager', 'admin', 'super_admin']));
$$;

-- Any staff role at all. Used for things every section needs — reaching the
-- dashboard, reading aggregate counts — never for an operation on a record.
create or replace function private.is_staff()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select private.has_role(
    array['membership_manager', 'content_manager', 'admin', 'super_admin']
  ));
$$;

-- `private` is not exposed over the Data API, but `authenticated` still needs
-- EXECUTE because RLS expressions are evaluated as the querying role.
revoke execute on function private.has_role(text[]) from public, anon;
revoke execute on function private.is_super_admin() from public, anon;
revoke execute on function private.can_manage_members() from public, anon;
revoke execute on function private.can_manage_content() from public, anon;
revoke execute on function private.is_staff() from public, anon;
grant execute on function private.has_role(text[]) to authenticated;
grant execute on function private.is_super_admin() to authenticated;
grant execute on function private.can_manage_members() to authenticated;
grant execute on function private.can_manage_content() to authenticated;
grant execute on function private.is_staff() to authenticated;

-- ------------------------------------------------- only a super admin grants --
-- Replaces the guard from 0002, which let any admin change any role — and so
-- let an admin promote themselves to super_admin once that role existed.
--
-- Rules:
--   * nobody may change their own role, super admin included (that is what
--     stops a lone compromised session from entrenching itself)
--   * assigning or removing a staff role requires super_admin
--   * promoting a member to volunteer/mentor stays with ordinary admins
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  staff constant text[] := array['membership_manager', 'content_manager', 'admin', 'super_admin'];
begin
  if new.role is not distinct from old.role then
    return new;
  end if;

  if new.id = (select auth.uid()) then
    raise exception 'You cannot change your own role';
  end if;

  if (old.role = any(staff) or new.role = any(staff)) then
    if not (select private.is_super_admin()) then
      raise exception 'Only a super administrator may assign or remove a staff role';
    end if;
  elsif not (select private.is_admin()) then
    raise exception 'Only an administrator may change a profile role';
  end if;

  return new;
end;
$$;

revoke execute on function public.guard_profile_role() from public, anon, authenticated;

-- --------------------------------------------- content moves to its own role --
-- These tables were gated on is_admin(). A content manager needs them, and a
-- membership manager does not, so they move to can_manage_content(). Reads
-- are untouched — published rows stay public.
do $$
declare t text;
begin
  foreach t in array array['events', 'posts', 'testimonials', 'leadership'] loop
    execute format('drop policy if exists %I on public.%I', t || ': admin writes', t);
    execute format('drop policy if exists %I on public.%I', t || ': admin updates', t);
    execute format('drop policy if exists %I on public.%I', t || ': admin deletes', t);

    execute format($f$
      create policy %I on public.%I for insert to authenticated
        with check ((select private.can_manage_content()))
    $f$, t || ': content staff writes', t);

    execute format($f$
      create policy %I on public.%I for update to authenticated
        using ((select private.can_manage_content()))
        with check ((select private.can_manage_content()))
    $f$, t || ': content staff updates', t);

    execute format($f$
      create policy %I on public.%I for delete to authenticated
        using ((select private.can_manage_content()))
    $f$, t || ': content staff deletes', t);
  end loop;
end $$;

-- Admin-visible drafts: the consolidated SELECT policies from 0005 call
-- is_admin(), so a content manager could not see their own unpublished rows.
do $$
declare t text;
begin
  foreach t in array array['events', 'posts'] loop
    execute format('drop policy if exists %I on public.%I',
                   t || ': member reads published, admin reads all', t);
    execute format($f$
      create policy %I on public.%I for select to authenticated
        using (status = 'published' or (select private.can_manage_content()))
    $f$, t || ': published, or content staff reads all', t);
  end loop;

  foreach t in array array['testimonials', 'leadership'] loop
    execute format('drop policy if exists %I on public.%I',
                   t || ': member reads published, admin reads all', t);
    execute format($f$
      create policy %I on public.%I for select to authenticated
        using (is_published or (select private.can_manage_content()))
    $f$, t || ': published, or content staff reads all', t);
  end loop;
end $$;

-- ------------------------------------------------------------- moderation ----
create or replace function public.admin_moderate_review(p_id bigint, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.can_manage_content()) then
    raise exception 'Content management access required';
  end if;
  if p_status not in ('pending', 'published', 'rejected') then
    raise exception 'Invalid status: %', p_status;
  end if;
  update public.reviews set status = p_status where id = p_id;
end;
$$;

create or replace function public.admin_moderate_comment(p_id bigint, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.can_manage_content()) then
    raise exception 'Content management access required';
  end if;
  if p_status not in ('pending', 'published', 'rejected') then
    raise exception 'Invalid status: %', p_status;
  end if;
  update public.post_comments set status = p_status where id = p_id;
end;
$$;

-- Review and comment moderation policies follow the same split.
drop policy if exists "reviews: admin moderates" on public.reviews;
create policy "reviews: content staff moderates"
  on public.reviews for update to authenticated
  using ((select private.can_manage_content()))
  with check ((select private.can_manage_content()));

drop policy if exists "comments: admin moderates" on public.post_comments;
create policy "comments: content staff moderates"
  on public.post_comments for update to authenticated
  using ((select private.can_manage_content()))
  with check ((select private.can_manage_content()));

-- --------------------------------- membership sections move to their role ----
-- Bodies re-check the predicate themselves, so holding EXECUTE is never
-- sufficient to call these.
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
  if not (select private.can_manage_members()) then
    raise exception 'Membership management access required';
  end if;
  if p_status not in ('pending', 'approved', 'rejected', 'suspended') then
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

create or replace function public.admin_review_volunteer(
  p_id bigint,
  p_status text,
  p_is_mentor boolean default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.can_manage_members()) then
    raise exception 'Membership management access required';
  end if;
  if p_status not in ('pending', 'approved', 'rejected', 'suspended') then
    raise exception 'Invalid status: %', p_status;
  end if;

  update public.volunteers
     set status      = p_status,
         is_mentor   = coalesce(p_is_mentor, is_mentor),
         review_note = coalesce(p_note, review_note),
         reviewed_at = now(),
         reviewed_by = (select auth.uid())
   where id = p_id;
end;
$$;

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
  if not (select private.can_manage_members()) then
    raise exception 'Membership management access required';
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

create or replace function public.admin_list_volunteers(p_status text default null)
returns setof public.volunteers
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  if not (select private.can_manage_members()) then
    raise exception 'Membership management access required';
  end if;
  return query
    select * from public.volunteers v
     where p_status is null or v.status = p_status
     order by v.created_at desc;
end;
$$;

create or replace function public.admin_list_contact_messages(p_handled boolean default null)
returns setof public.contact_messages
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  if not (select private.can_manage_members()) then
    raise exception 'Membership management access required';
  end if;
  return query
    select * from public.contact_messages c
     where p_handled is null or c.handled = p_handled
     order by c.created_at desc;
end;
$$;

create or replace function public.admin_mark_contact_handled(p_id bigint, p_handled boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.can_manage_members()) then
    raise exception 'Membership management access required';
  end if;
  update public.contact_messages set handled = p_handled where id = p_id;
end;
$$;

-- The guard trigger blocks a volunteer editing their own review fields by
-- checking is_admin(); widen it so a membership manager is also allowed.
create or replace function public.guard_volunteer_review_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select private.can_manage_members()) then
    return new;
  end if;

  if new.status      is distinct from old.status
     or new.is_mentor   is distinct from old.is_mentor
     or new.reviewed_at is distinct from old.reviewed_at
     or new.reviewed_by is distinct from old.reviewed_by
     or new.review_note is distinct from old.review_note then
    raise exception 'Only an administrator may change review status or mentor standing';
  end if;

  return new;
end;
$$;

revoke execute on function public.guard_volunteer_review_fields() from public, anon, authenticated;

-- Membership-side table policies follow the same split.
drop policy if exists "members: admin updates" on public.members;
create policy "members: membership staff updates"
  on public.members for update to authenticated
  using ((select private.can_manage_members()))
  with check ((select private.can_manage_members()));

drop policy if exists "members: admin deletes" on public.members;
create policy "members: membership staff deletes"
  on public.members for delete to authenticated
  using ((select private.can_manage_members()));

drop policy if exists "volunteers: admin updates" on public.volunteers;
create policy "volunteers: membership staff updates"
  on public.volunteers for update to authenticated
  using ((select private.can_manage_members()))
  with check ((select private.can_manage_members()));

drop policy if exists "volunteers: admin deletes" on public.volunteers;
create policy "volunteers: membership staff deletes"
  on public.volunteers for delete to authenticated
  using ((select private.can_manage_members()));

drop policy if exists "contact: admin updates" on public.contact_messages;
create policy "contact: membership staff updates"
  on public.contact_messages for update to authenticated
  using ((select private.can_manage_members()))
  with check ((select private.can_manage_members()));

drop policy if exists "contact: admin reads" on public.contact_messages;
create policy "contact: membership staff reads"
  on public.contact_messages for select to authenticated
  using ((select private.can_manage_members()));

-- Staff need to see each other's rows to administer them; everyone else keeps
-- seeing only their own.
drop policy if exists "profiles: own row or admin" on public.profiles;
create policy "profiles: own row or staff"
  on public.profiles for select to authenticated
  using (
    (select auth.uid()) = id
    or (select private.is_admin())
    or (select private.can_manage_members())
  );

-- ============================================================================
-- Promoting the first super admin
--
-- No session can grant itself a staff role, so the first one has to be set
-- out of band. Run this once in the SQL editor, with the trigger disabled for
-- the statement, substituting the real address:
--
--   alter table public.profiles disable trigger profiles_guard_role;
--   update public.profiles set role = 'super_admin'
--    where email = 'you@example.org';
--   alter table public.profiles enable trigger profiles_guard_role;
--
-- After that, every further role change goes through the dashboard.
-- ============================================================================
