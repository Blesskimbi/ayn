-- ============================================================================
-- Fix: every read of member-photos failed with
--
--   ERROR 42501: permission denied for table members
--
-- Found by opening a pending application in the dashboard — the photo came
-- back "Unavailable" even for a super admin.
--
-- Cause: the policies added in public_profile_photos test
-- `m.user_id = auth.uid()` to let an applicant see their own photo. But
-- `user_id` is one of the columns deliberately revoked from anon and
-- authenticated in tighten_table_grants, so that the auth id of every
-- directory member stays unreachable. Column privileges are checked before
-- RLS, so referencing an ungranted column in a policy makes the whole
-- statement fail.
--
-- And because permissive SELECT policies are OR'd, Postgres evaluates all of
-- them — so that single policy broke reads that the other policies would
-- have allowed, including staff review.
--
-- Fix: move the row test into one `security definer` helper. Inside it the
-- query runs as the owner, so the column grants of the calling role never
-- come into it, and `user_id` stays ungranted to anon and authenticated.
-- Collapsing to one policy also removes three overlapping permissive
-- policies on the same role and action.
-- ============================================================================

create or replace function private.can_read_member_photo(p_name text)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select
    -- staff reviewing an application, whatever its status
    (select private.can_manage_members())
    -- published: approved and the person opted in
    or exists (
      select 1 from public.members m
      where m.photo_path = p_name
        and ((m.status = 'approved' and m.consent_public)
             or m.user_id = (select auth.uid()))
    )
    or exists (
      select 1 from public.volunteers v
      where v.photo_path = p_name
        and ((v.status = 'approved' and v.consent_public)
             or v.user_id = (select auth.uid()))
    );
$$;

-- anon needs this for the public directory. The function body runs as its
-- owner, so granting EXECUTE does not grant anon anything on public.members.
revoke execute on function private.can_read_member_photo(text) from public;
grant execute on function private.can_read_member_photo(text) to anon, authenticated;

-- Owner-replace needs its own, narrower test: being able to see a photo is
-- not permission to overwrite it.
create or replace function private.owns_member_photo(p_name text)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.volunteers v
    where v.photo_path = p_name
      and v.user_id = (select auth.uid())
  ) or exists (
    select 1 from public.members m
    where m.photo_path = p_name
      and m.user_id = (select auth.uid())
  );
$$;

revoke execute on function private.owns_member_photo(text) from public, anon;
grant execute on function private.owns_member_photo(text) to authenticated;

-- ------------------------------------------- one SELECT policy per bucket --
drop policy if exists "member photos: approved and consented are readable" on storage.objects;
drop policy if exists "member photos: owner reads own" on storage.objects;
drop policy if exists "member photos: membership staff reads" on storage.objects;

create policy "member photos: owner, staff, or published"
  on storage.objects for select
  to anon, authenticated
  using (
    bucket_id = 'member-photos'
    and (select private.can_read_member_photo(name))
  );

drop policy if exists "member photos: owner replaces own" on storage.objects;
drop policy if exists "member photos: membership staff updates" on storage.objects;

create policy "member photos: owner or staff replaces"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'member-photos'
    and (
      (select private.can_manage_members())
      or (select private.owns_member_photo(name))
    )
  )
  with check (bucket_id = 'member-photos');
