-- ============================================================================
-- Give the two manager roles the storage access their sections need.
--
-- The bucket policies from 0003 all gate on private.is_admin(), which now
-- means admin or super_admin only. That leaves two sections unusable:
--
--   * a membership_manager cannot read member-photos, so "review the photo
--     before publishing the profile" — the entire reason that bucket is
--     private — is impossible for the role whose job it is
--   * a content_manager cannot write public-media, so they cannot add an
--     image to an event, post or ambassador profile
--
-- Both widen to the matching predicate. Nothing becomes public: these are
-- still staff-only policies, just keyed to the right staff.
-- ============================================================================

-- ------------------------------------------------- member photos: review ---
drop policy if exists "member photos: admin reads" on storage.objects;
create policy "member photos: membership staff reads"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'member-photos' and (select private.can_manage_members()));

drop policy if exists "member photos: admin updates" on storage.objects;
create policy "member photos: membership staff updates"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'member-photos' and (select private.can_manage_members()))
  with check (bucket_id = 'member-photos' and (select private.can_manage_members()));

drop policy if exists "member photos: admin deletes" on storage.objects;
create policy "member photos: membership staff deletes"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'member-photos' and (select private.can_manage_members()));

-- -------------------------------------------------- public media: upload ---
drop policy if exists "public media: admin uploads" on storage.objects;
create policy "public media: content staff uploads"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'public-media' and (select private.can_manage_content()));

drop policy if exists "public media: admin updates" on storage.objects;
create policy "public media: content staff updates"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'public-media' and (select private.can_manage_content()))
  with check (bucket_id = 'public-media' and (select private.can_manage_content()));

drop policy if exists "public media: admin deletes" on storage.objects;
create policy "public media: content staff deletes"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'public-media' and (select private.can_manage_content()));

-- ------------------------------------------------- cohort videos: review ---
drop policy if exists "cohort videos: admin reads" on storage.objects;
create policy "cohort videos: content staff reads"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'cohort-videos' and (select private.can_manage_content()));

drop policy if exists "cohort videos: admin uploads" on storage.objects;
create policy "cohort videos: content staff uploads"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'cohort-videos' and (select private.can_manage_content()));

drop policy if exists "cohort videos: admin updates" on storage.objects;
create policy "cohort videos: content staff updates"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'cohort-videos' and (select private.can_manage_content()))
  with check (bucket_id = 'cohort-videos' and (select private.can_manage_content()));

drop policy if exists "cohort videos: admin deletes" on storage.objects;
create policy "cohort videos: content staff deletes"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'cohort-videos' and (select private.can_manage_content()));
