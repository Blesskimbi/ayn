-- ============================================================================
-- Volunteer profiles, mentors, and member activity.
--
--   * anyone may sign up and become a volunteer; `mentor` is assigned by an
--     admin and can never be self-granted
--   * volunteers own an editable profile (country, school or job, field of
--     study, bio, photo, links)
--   * volunteers can write reviews, record events attended, and reply to blog
--     posts
--
-- Every table created here revokes the blanket grant Supabase's default
-- privileges hand to anon/authenticated, then grants only what is needed.
-- ============================================================================

-- ----------------------------------------------------------- roles ---------
-- 'volunteer' is what signup produces. 'mentor' is admin-assigned; the
-- existing profiles_guard_role trigger already blocks self-promotion.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('member', 'volunteer', 'mentor', 'admin'));

alter table public.profiles alter column role set default 'volunteer';

-- --------------------------------------------- volunteers become profiles --
alter table public.volunteers
  add column if not exists institution    text,
  add column if not exists occupation     text,
  add column if not exists field_of_study text,
  add column if not exists bio            text,
  add column if not exists links          jsonb not null default '{}'::jsonb,
  add column if not exists consent_public boolean not null default false,
  add column if not exists is_mentor      boolean not null default false,
  add column if not exists updated_at     timestamptz not null default now();

create index if not exists volunteers_public_idx on public.volunteers (status, consent_public)
  where status = 'approved' and consent_public;
create index if not exists volunteers_mentor_idx on public.volunteers (is_mentor)
  where is_mentor;
create index if not exists volunteers_country_idx on public.volunteers (country);

create trigger volunteers_touch_updated_at
  before update on public.volunteers
  for each row execute function public.touch_updated_at();

-- A volunteer may edit their own profile but must not approve themselves or
-- award themselves mentor status. Enforced by trigger rather than inside the
-- policy: a subquery on volunteers from within a volunteers policy recurses.
create or replace function public.guard_volunteer_review_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select private.is_admin()) then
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

create trigger volunteers_guard_review_fields
  before update on public.volunteers
  for each row execute function public.guard_volunteer_review_fields();

revoke execute on function public.guard_volunteer_review_fields() from public, anon, authenticated;

-- ------------------------------------------------- volunteer self-service --
drop policy if exists "volunteers: public may apply" on public.volunteers;

create policy "volunteers: public may apply"
  on public.volunteers for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and is_mentor = false
    and reviewed_at is null
    and reviewed_by is null
    -- A signed-in applicant must claim their own row, not someone else's.
    and (user_id is null or user_id = (select auth.uid()))
  );

create policy "volunteers: owner updates own"
  on public.volunteers for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------- volunteer directory --
-- Same shape as member_directory: security_invoker view over column grants,
-- so a row filter and a column filter both have to agree. email, phone,
-- motivation, availability and review fields are granted to nobody.
create view public.volunteer_directory
with (security_invoker = true)
as
  select
    v.id,
    v.full_name,
    v.country,
    v.institution,
    v.occupation,
    v.field_of_study,
    v.bio,
    v.skills,
    v.interests,
    v.links,
    v.photo_path,
    v.is_mentor,
    v.created_at
  from public.volunteers v
  where v.status = 'approved'
    and v.consent_public;

comment on view public.volunteer_directory is
  'Approved + consented volunteers. security_invoker keeps volunteers RLS in force; column grants keep email/motivation unreachable.';

create policy "volunteers: anon reads directory"
  on public.volunteers for select to anon
  using (status = 'approved' and consent_public);

-- Replace the authenticated select policy so the directory is visible to
-- signed-in users too, alongside their own row and the admin view.
drop policy if exists "volunteers: own row or admin" on public.volunteers;

create policy "volunteers: directory, own row, or admin"
  on public.volunteers for select to authenticated
  using (
    (status = 'approved' and consent_public)
    or (select auth.uid()) = user_id
    or (select private.is_admin())
  );

-- Full-table select would expose email and motivation of every directory
-- volunteer to anyone signed in. Column grants prevent that; owners and
-- admins reach the rest through the RPCs below.
revoke select on public.volunteers from anon, authenticated;

grant select (id, full_name, country, institution, occupation, field_of_study,
              bio, skills, interests, links, photo_path, is_mentor,
              created_at, status, consent_public)
  on public.volunteers to anon, authenticated;

grant select on public.volunteer_directory to anon, authenticated;

-- The owner needs to write these columns on their own row.
grant update (full_name, country, institution, occupation, field_of_study,
              bio, skills, interests, links, photo_path, consent_public,
              motivation, availability)
  on public.volunteers to authenticated;

-- --------------------------------------------------------- admin RPCs ------
create or replace function public.admin_list_volunteers(p_status text default null)
returns setof public.volunteers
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
    select * from public.volunteers v
     where p_status is null or v.status = p_status
     order by v.created_at desc;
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
  if not (select private.is_admin()) then
    raise exception 'Administrator access required';
  end if;
  if p_status not in ('pending', 'approved', 'rejected') then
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

revoke execute on function public.admin_list_volunteers(text) from public, anon;
revoke execute on function public.admin_review_volunteer(bigint, text, boolean, text) from public, anon;
grant execute on function public.admin_list_volunteers(text) to authenticated;
grant execute on function public.admin_review_volunteer(bigint, text, boolean, text) to authenticated;

-- ============================================================================
-- Activity: reviews, events attended, blog replies
-- ============================================================================

-- ----------------------------------------------------------------- reviews --
create table public.reviews (
  id bigint generated always as identity primary key,
  author_id uuid not null references auth.users (id) on delete cascade,
  rating smallint,
  body text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  constraint reviews_rating_check check (rating is null or rating between 1 and 5),
  constraint reviews_status_check check (status in ('pending', 'published', 'rejected'))
);

create index reviews_author_idx on public.reviews (author_id);
create index reviews_status_idx on public.reviews (status, created_at desc);

-- -------------------------------------------------------- event attendance --
create table public.event_attendance (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);

create index event_attendance_event_idx on public.event_attendance (event_id);
create index event_attendance_user_idx on public.event_attendance (user_id);

-- ----------------------------------------------------------- post comments --
create table public.post_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  constraint post_comments_status_check check (status in ('pending', 'published', 'rejected'))
);

create index post_comments_post_idx on public.post_comments (post_id, status);
create index post_comments_author_idx on public.post_comments (author_id);

alter table public.reviews          enable row level security;
alter table public.event_attendance enable row level security;
alter table public.post_comments    enable row level security;

-- Supabase default privileges grant ALL on new tables to anon/authenticated.
revoke all on public.reviews, public.event_attendance, public.post_comments
  from anon, authenticated;

-- ------------------------------------------------------- activity policies --
create policy "reviews: anon reads published"
  on public.reviews for select to anon
  using (status = 'published');

create policy "reviews: published, own, or admin"
  on public.reviews for select to authenticated
  using (
    status = 'published'
    or (select auth.uid()) = author_id
    or (select private.is_admin())
  );

create policy "reviews: author writes own"
  on public.reviews for insert to authenticated
  with check ((select auth.uid()) = author_id and status = 'pending');

create policy "reviews: admin moderates"
  on public.reviews for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "reviews: author or admin deletes"
  on public.reviews for delete to authenticated
  using ((select auth.uid()) = author_id or (select private.is_admin()));

create policy "attendance: own or admin"
  on public.event_attendance for select to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

create policy "attendance: own insert"
  on public.event_attendance for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "attendance: own delete"
  on public.event_attendance for delete to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

create policy "comments: anon reads published"
  on public.post_comments for select to anon
  using (status = 'published');

create policy "comments: published, own, or admin"
  on public.post_comments for select to authenticated
  using (
    status = 'published'
    or (select auth.uid()) = author_id
    or (select private.is_admin())
  );

create policy "comments: author writes own"
  on public.post_comments for insert to authenticated
  with check ((select auth.uid()) = author_id and status = 'pending');

create policy "comments: admin moderates"
  on public.post_comments for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "comments: author or admin deletes"
  on public.post_comments for delete to authenticated
  using ((select auth.uid()) = author_id or (select private.is_admin()));

-- ------------------------------------------------------- activity grants ---
grant select on public.reviews, public.post_comments to anon, authenticated;
grant insert on public.reviews, public.post_comments to authenticated;
grant update, delete on public.reviews, public.post_comments to authenticated;
grant select, insert, delete on public.event_attendance to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
