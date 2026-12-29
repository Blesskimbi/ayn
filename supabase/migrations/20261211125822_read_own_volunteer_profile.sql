-- ============================================================================
-- RECOVERED FROM THE LIVE DATABASE, 2026-12-18.
--
-- This migration was applied to project florlsabrjgzqfuztewb on 2026-12-11 but
-- was never committed to this repository. It was read back verbatim from
-- supabase_migrations.schema_migrations and restored here so that rebuilding
-- the database from these files produces the schema that is actually running.
--
-- Without it, public.my_volunteer_profile() does not exist, and
-- getMyVolunteerProfile() in app/src/lib/api.js, which every visit to the
-- ambassador profile form calls, fails.
--
-- The body below is unchanged from what is deployed. Do not "tidy" it: its
-- only job is to match production.
-- ============================================================================

-- The read side of the duplicate-profile bug.
--
-- `authenticated` holds column-level SELECT on public.volunteers that
-- deliberately excludes email, user_id, motivation, availability and the
-- review fields. A client select naming any of those fails outright with
-- "permission denied for table volunteers", so the owner could not read their
-- own profile back, the UI concluded they had none, and the next save
-- inserted a second row.
--
-- The grants are correct and are left exactly as they are. The owner's full
-- row is returned through a definer function instead, which is how the rest
-- of this schema already exposes gated columns.
--
-- Returns jsonb so adding a field later needs no signature change, and null
-- when the caller has no profile.
create or replace function public.my_volunteer_profile()
returns jsonb
language sql
security definer
stable
set search_path = ''
as $$
  select to_jsonb(v) - 'reviewed_by'
    from public.volunteers v
   where v.user_id = (select auth.uid())
   order by v.created_at desc
   limit 1;
$$;

revoke execute on function public.my_volunteer_profile() from public, anon;
grant execute on function public.my_volunteer_profile() to authenticated;

-- The duplicate backup holds email addresses and review notes. RLS with no
-- policy already denies every row, but the table should not carry Data API
-- grants either.
--
-- Guarded because of the one ordering wrinkle in this history: the table is
-- created by 20261211140000, which sorts AFTER this file even though it was
-- applied BEFORE it on the hosted project. Replaying the directory in
-- filename order therefore reaches this line first, and an unguarded revoke
-- aborts the whole rebuild. The same revoke now also sits beside the CREATE
-- TABLE in 20261211140000, so the end state is identical whichever order a
-- database is built in.
do $$
begin
  if to_regclass('public.volunteers_duplicate_backup') is not null then
    revoke all on public.volunteers_duplicate_backup from anon, authenticated;
  end if;
end $$;
