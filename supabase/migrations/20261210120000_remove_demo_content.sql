-- ============================================================================
-- Remove the seeded demo content from the live database.
--
-- Why
-- ---
-- supabase/seed.sql populated the site with fixtures so the layout could be
-- reviewed before AYN had real people in it: 20 invented ambassadors with
-- fabricated names, countries, occupations and biographies, illustrated
-- DiceBear portraits, and matching membership applications. 18 of them are
-- published and publicly readable through public.volunteer_directory and
-- public.member_directory, which means a search engine would index fictional
-- people as African Youth Nexus ambassadors.
--
-- It also removes the seeded ACCOUNTS, which matter more than the content:
-- seed.sql publishes one shared password for all of them and promotes
-- admin@ayn.test to the admin role. That file is committed to a public
-- repository. Until these rows are gone, anyone who reads the repo can sign
-- in to the admin console.
--
-- What matches
-- ------------
-- Every fixture address ends in @ayn.test. `.test` is reserved by RFC 2606
-- and can never be delivered to, so no real applicant, member or
-- administrator can ever hold one. The predicate cannot widen over time.
--
-- What deleting an account cascades into
-- --------------------------------------
--   public.profiles          ON DELETE CASCADE  — the fixture's own row
--   public.reviews           ON DELETE CASCADE  — anything it authored
--   public.post_comments     ON DELETE CASCADE  — anything it authored
--   public.event_attendance  ON DELETE CASCADE  — its own attendance
--   members.reviewed_by      ON DELETE SET NULL
--   volunteers.reviewed_by   ON DELETE SET NULL  <- fires a BEFORE UPDATE
--                            trigger that refuses the write unless is_admin();
--                            see the note further down.
--   posts.author_id, events.created_by, …       ON DELETE SET NULL
--
-- Everything in the CASCADE group was authored by a fixture account, so it is
-- fixture content by definition. The SET NULL group is the one to know about:
-- if a genuine membership application was reviewed while signed in as
-- admin@ayn.test, that application survives untouched but loses the record of
-- who approved it. The notices below report whether that applies here.
--
-- Recovery
-- --------
-- Everything deleted is a fixture and is recreated exactly by re-running
-- supabase/seed.sql, which holds the authoritative copy of every field and
-- pins each account to a fixed UUID. Nothing here is unique or
-- unreproducible. The testimonials are not deleted at all (see below).
-- ============================================================================

begin;

-- ------------------------------------------------------------- pre-flight --
-- Printed by `supabase db push`, so the person applying this sees exactly
-- what it is about to touch rather than taking the comment's word for it.
do $$
declare
  v_volunteers  int;
  v_members     int;
  v_users       int;
  v_reviewed_m  int;
  v_reviewed_v  int;
begin
  select count(*) into v_volunteers from public.volunteers where email like '%@ayn.test';
  select count(*) into v_members    from public.members    where email like '%@ayn.test';
  select count(*) into v_users      from auth.users        where email like '%@ayn.test';

  -- Genuine rows that would lose their reviewer attribution.
  select count(*) into v_reviewed_m
    from public.members m
   where m.email not like '%@ayn.test'
     and m.reviewed_by in (select id from auth.users where email like '%@ayn.test');

  select count(*) into v_reviewed_v
    from public.volunteers v
   where v.email not like '%@ayn.test'
     and v.reviewed_by in (select id from auth.users where email like '%@ayn.test');

  raise notice 'demo volunteers to delete: %', v_volunteers;
  raise notice 'demo members to delete: %', v_members;
  raise notice 'demo accounts to delete: %', v_users;
  raise notice 'GENUINE members that will lose reviewed_by: %', v_reviewed_m;
  raise notice 'GENUINE volunteers that will lose reviewed_by: %', v_reviewed_v;
end $$;

-- ------------------------------------------------------- demo ambassadors --
-- Removes the names, biographies, skills, links and the photo_path pointing at
-- the illustrated portraits in one go. The portrait files themselves were
-- deleted from app/public/img/volunteers/ in the same commit.
delete from public.volunteers
 where email like '%@ayn.test';

-- --------------------------------------------------- demo membership rows --
-- public.member_directory is a public view over public.members, so these are
-- readable over the REST API even though no page renders them today.
delete from public.members
 where email like '%@ayn.test';

-- ---------------------------------------------------------- demo accounts --
-- The reason this migration is urgent. See the header.
--
-- Deleting an auth.users row fails with Supabase's opaque "Database error
-- deleting user" whenever something still references it. Every foreign key in
-- AYN's own schema is CASCADE or SET NULL, but storage.objects.owner points at
-- auth.users and in many projects carries no ON DELETE action at all — so any
-- file uploaded while signed in as a fixture account pins that account in
-- place.
--
-- Those files are not fixtures. If someone uploaded a real event photo or
-- article image while signed in as admin@ayn.test — entirely likely, since it
-- was the account with the known password and the admin role — the file is
-- genuine AYN content. So ownership is detached and the objects are kept.
do $$
declare
  v_detached int := 0;
  v_blocking boolean;
begin
  if to_regclass('storage.objects') is null then
    return;
  end if;

  -- Only clear ownership if a storage foreign key would actually block the
  -- delete. Where there is no such constraint — newer Supabase projects, this
  -- one included — nulling `owner` would throw away the record of who
  -- uploaded a file for no benefit at all.
  select exists (
    select 1
      from pg_constraint con
     where con.contype   = 'f'
       and con.confrelid = 'auth.users'::regclass
       and con.conrelid  = 'storage.objects'::regclass
       and con.confdeltype in ('a', 'r')   -- NO ACTION / RESTRICT
  ) into v_blocking;

  if not v_blocking then
    raise notice 'storage.objects has no blocking reference to auth.users - leaving uploader attribution intact';
    return;
  end if;

  execute $q$
    update storage.objects
       set owner = null
     where owner in (select id from auth.users where email like '%@ayn.test')
  $q$;
  get diagnostics v_detached = row_count;

  -- Newer projects carry owner_id (text) alongside owner (uuid).
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'storage' and table_name = 'objects' and column_name = 'owner_id'
  ) then
    execute $q$
      update storage.objects
         set owner_id = null
       where owner_id in (select id::text from auth.users where email like '%@ayn.test')
    $q$;
  end if;

  raise notice 'storage objects detached from fixture accounts (files kept): %', v_detached;
end $$;

-- THE actual cause of Supabase's "Database error deleting user".
--
-- volunteers.reviewed_by is ON DELETE SET NULL, so removing an account makes
-- Postgres issue an UPDATE on public.volunteers. public.volunteers carries a
-- BEFORE UPDATE trigger, volunteers_guard_review_fields, which raises
-- 'Only an administrator may change review status or mentor standing' unless
-- private.is_admin() is true — and during a migration there is no auth.uid(),
-- so it never is. The guard is doing its job; it simply cannot tell a
-- cascade from a member trying to approve themselves.
--
-- So it is switched off for the length of this statement and switched back on
-- immediately. ALTER TABLE ... DISABLE TRIGGER is transactional, so if
-- anything below fails the rollback restores the guard with everything else.
-- This mirrors what supabase/seed.sql already does with profiles_guard_role.
--
-- The one row affected is a genuine ambassador application that was approved
-- while signed in as admin@ayn.test. It keeps its approved status and loses
-- only the record of who approved it.
alter table public.volunteers disable trigger volunteers_guard_review_fields;

do $$
begin
  delete from auth.users where email like '%@ayn.test';
exception
  when foreign_key_violation or integrity_constraint_violation then
    -- Turn Postgres's message into something actionable rather than letting
    -- it surface as the dashboard's "Database error deleting user".
    raise exception using
      message = 'the fixture accounts are still referenced by something',
      detail  = sqlerrm,
      hint    = 'Run supabase/diagnose_user_delete.sql in the SQL editor: it lists '
             || 'every foreign key pointing at auth.users and flags the one blocking '
             || 'the delete.';
end $$;

alter table public.volunteers enable trigger volunteers_guard_review_fields;

-- ----------------------------------------------------- seeded testimonials --
-- UNPUBLISHED, not deleted, and deliberately so: the repository contradicts
-- itself about them. The seed migration that inserted them calls them "real
-- quotes from the first cohort, published without names", while
-- app/src/data/content.js carries the same three strings under `demo: true`
-- with the comment "DEMO - written to exercise the reference card". One of
-- those is wrong and the difference matters.
--
-- Unpublishing takes them off the public site immediately, which is what was
-- asked, without destroying something that may be genuine feedback from real
-- cohort members. Flip is_published back to true in the admin console if AYN
-- confirms they are real; delete them if AYN confirms they are not.
update public.testimonials
   set is_published = false
 where quote in (
   'The cohort gave me a reading habit I had wanted for years but never managed on my own.',
   'The CV and interview sessions were the first practical career help I had ever received. I walked into my next interview prepared.',
   'Meeting young people from five other countries changed how I think about my own work and what is possible.'
 );

-- ------------------------------------------------------------ post-flight --
do $$
declare
  v_left_v int;
  v_left_m int;
  v_left_u int;
  v_real_v int;
  v_real_m int;
  v_shown  int;
begin
  select count(*) into v_left_v from public.volunteers where email like '%@ayn.test';
  select count(*) into v_left_m from public.members    where email like '%@ayn.test';
  select count(*) into v_left_u from auth.users        where email like '%@ayn.test';
  select count(*) into v_real_v from public.volunteers;
  select count(*) into v_real_m from public.members;
  select count(*) into v_shown  from public.volunteer_directory;

  if v_left_v <> 0 or v_left_m <> 0 or v_left_u <> 0 then
    raise exception 'demo rows survived: volunteers=%, members=%, users=%',
      v_left_v, v_left_m, v_left_u;
  end if;

  raise notice 'demo content removed.';
  raise notice 'genuine volunteers remaining: %', v_real_v;
  raise notice 'genuine members remaining: %', v_real_m;
  raise notice 'public ambassador directory now shows: % profile(s)', v_shown;
end $$;

commit;

-- ============================================================================
-- Deliberately NOT touched
-- ============================================================================
-- public.posts    — the three seeded rows are real article titles AYN intends
--                   to write. They have empty bodies, so the site already
--                   treats them as stubs: noindex, no Article structured data
--                   and absent from sitemap.xml. They become indexable the
--                   moment someone writes them.
-- public.events   — three seeded announcements with no start date. No Event
--                   structured data is emitted without one, so nothing false
--                   is published; they need real dates, not deletion.
-- public.leadership — empty.
-- Any row belonging to a real person — the predicate cannot reach one.
-- ============================================================================
