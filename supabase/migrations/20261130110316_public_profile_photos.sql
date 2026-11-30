-- ============================================================================
-- Let an approved, consented profile photo actually be displayed.
--
-- The bug: applicants upload into `member-photos`, which is private and
-- readable only by staff. That is right for review, but it meant an approved
-- member's photo could never be shown — there was no path from the bucket to
-- a visitor. The volunteer directory only appeared to work because the seed
-- stores app-relative paths like /img/volunteers/x.svg rather than storage
-- keys, so the browser was loading bundled files, not storage objects.
--
-- The fix keeps the bucket private and adds one SELECT policy that admits a
-- reader only for an object some approved, consented row actually points at.
-- Publication stays a property of the record, not of the file: suspend a
-- member and their photo becomes unreadable in the same statement, with no
-- second thing to remember to do.
--
-- Signed URLs are then mintable for exactly those objects and no others.
-- ============================================================================

create policy "member photos: approved and consented are readable"
  on storage.objects for select
  to anon, authenticated
  using (
    bucket_id = 'member-photos'
    and (
      exists (
        select 1
        from public.members m
        where m.photo_path = storage.objects.name
          and m.status = 'approved'
          and m.consent_public
      )
      or exists (
        select 1
        from public.volunteers v
        where v.photo_path = storage.objects.name
          and v.status = 'approved'
          and v.consent_public
      )
    )
  );

-- The policy above is a correlated lookup on every object read, so the two
-- columns it joins on need to be indexable. Partial, because only approved
-- and consented rows are ever probed.
create index if not exists members_photo_path_public_idx
  on public.members (photo_path)
  where status = 'approved' and consent_public and photo_path is not null;

create index if not exists volunteers_photo_path_public_idx
  on public.volunteers (photo_path)
  where status = 'approved' and consent_public and photo_path is not null;

-- An applicant should be able to see the photo on their own pending
-- application, which the policy above does not cover (the row is not yet
-- approved). Keyed on the owner's row, so it grants nothing about anyone else.
create policy "member photos: owner reads own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'member-photos'
    and (
      exists (
        select 1 from public.members m
        where m.photo_path = storage.objects.name
          and m.user_id = (select auth.uid())
      )
      or exists (
        select 1 from public.volunteers v
        where v.photo_path = storage.objects.name
          and v.user_id = (select auth.uid())
      )
    )
  );

-- A volunteer editing their own profile replaces their photo, which is an
-- upsert — and upsert needs INSERT, SELECT and UPDATE together. INSERT is
-- already granted to everyone, SELECT comes from the policy above, so only
-- UPDATE is missing. Without it, replacing a photo fails silently while a
-- first upload succeeds.
create policy "member photos: owner replaces own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'member-photos'
    and exists (
      select 1 from public.volunteers v
      where v.photo_path = storage.objects.name
        and v.user_id = (select auth.uid())
    )
  )
  with check (bucket_id = 'member-photos');
