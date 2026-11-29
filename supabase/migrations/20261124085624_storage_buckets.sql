-- ============================================================================
-- African Youth Nexus — storage buckets and access control
--
-- Three buckets:
--   member-photos   private  — applicant photos, visible once approved+consented
--   public-media    public   — event/post/leadership imagery published by admins
--   cohort-videos   private  — testimonial video uploads awaiting consent review
--
-- Note on upsert: replacing a file needs INSERT + SELECT + UPDATE together.
-- Granting INSERT alone makes new uploads work while replacement silently
-- fails, so admin policies below cover all three.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('member-photos', 'member-photos', false, 5242880,
   array['image/jpeg', 'image/png', 'image/webp']),
  ('public-media', 'public-media', true, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
  ('cohort-videos', 'cohort-videos', false, 209715200,
   array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do nothing;

-- -------------------------------------------------------- member-photos ----
-- Applicants upload before they have an account, so anon may insert. Reads
-- are restricted to admins; the public directory serves photos through signed
-- URLs minted server-side rather than by making the bucket public.
create policy "member photos: anyone may upload"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'member-photos');

create policy "member photos: admin reads"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'member-photos' and (select private.is_admin()));

create policy "member photos: admin updates"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'member-photos' and (select private.is_admin()))
  with check (bucket_id = 'member-photos' and (select private.is_admin()));

create policy "member photos: admin deletes"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'member-photos' and (select private.is_admin()));

-- --------------------------------------------------------- public-media ----
create policy "public media: readable by all"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'public-media');

create policy "public media: admin uploads"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'public-media' and (select private.is_admin()));

create policy "public media: admin updates"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'public-media' and (select private.is_admin()))
  with check (bucket_id = 'public-media' and (select private.is_admin()));

create policy "public media: admin deletes"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'public-media' and (select private.is_admin()));

-- -------------------------------------------------------- cohort-videos ----
-- Private until a participant's consent is confirmed and an admin publishes
-- the testimonial. No anon policy at all.
create policy "cohort videos: admin reads"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'cohort-videos' and (select private.is_admin()));

create policy "cohort videos: admin uploads"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'cohort-videos' and (select private.is_admin()));

create policy "cohort videos: admin updates"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'cohort-videos' and (select private.is_admin()))
  with check (bucket_id = 'cohort-videos' and (select private.is_admin()));

create policy "cohort videos: admin deletes"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'cohort-videos' and (select private.is_admin()));
