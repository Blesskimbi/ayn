-- ============================================================================
-- One ambassador profile per person, enforced by the database.
--
-- The bug
-- -------
-- Editing an ambassador profile could create a second row instead of updating
-- the first. public.volunteers had no uniqueness constraint of any kind, and
-- the decision between INSERT and UPDATE was made in the browser from a piece
-- of component state: if that state was empty, a failed reload, a second
-- submit before the first finished, a RETURNING clause that came back empty,
-- the next save inserted again. Three rows for one person were produced this
-- way in production within five minutes.
--
-- Fixing the client alone cannot hold: any future code path, double-click or
-- concurrent request reopens it. So the invariant moves into the database, and
-- the INSERT/UPDATE decision moves to the server, where it is made from the
-- authenticated identity rather than from client state.
--
-- Three parts:
--   1. merge the existing duplicates, losing nothing
--   2. unique indexes on the owning account and on the email address
--   3. save_my_volunteer_profile(), an atomic upsert keyed on auth.uid()
-- ============================================================================

begin;

-- ------------------------------------------------------- 1. de-duplicate --
-- Keep one row per email: prefer an approved row, then the one that has been
-- edited most recently, then the newest. Everything else in the group has
-- been superseded by it.
--
-- Checked by hand before writing this, field by field, on the single affected
-- group (ekambidylan10@gmail.com, ids 37/38/39): 38 and 39 were byte-identical
-- (same bio hash, same skills, interests, links and photo), and 37 was an
-- earlier draft of the same bio with the same everything else. Nothing unique
-- to the discarded rows is lost. The losing rows are copied into a backup
-- table first so the decision is reversible.
create table if not exists public.volunteers_duplicate_backup
  (like public.volunteers including defaults);

comment on table public.volunteers_duplicate_backup is
  'Rows removed by 20261211140000 when collapsing duplicate ambassador '
  'profiles. Kept so the merge is reversible. Safe to drop once the result '
  'has been reviewed.';

alter table public.volunteers_duplicate_backup enable row level security;
-- No policies: unreachable over the Data API. Staff read it through the SQL
-- editor if they ever need it.
--
-- The grants go too, here rather than only in 20261211125822: that file sorts
-- earlier but was applied later, so on a from-scratch replay it runs before
-- this table exists. Revoking in both places costs nothing and means a
-- rebuilt database matches the hosted one.
revoke all on public.volunteers_duplicate_backup from anon, authenticated;

with ranked as (
  select id,
         row_number() over (
           partition by lower(trim(email))
           order by (status = 'approved') desc, updated_at desc, created_at desc, id desc
         ) as rn
    from public.volunteers
),
losers as (select id from ranked where rn > 1)
insert into public.volunteers_duplicate_backup
select v.* from public.volunteers v join losers l on l.id = v.id;

with ranked as (
  select id,
         row_number() over (
           partition by lower(trim(email))
           order by (status = 'approved') desc, updated_at desc, created_at desc, id desc
         ) as rn
    from public.volunteers
)
delete from public.volunteers
 where id in (select id from ranked where rn > 1);

-- The same person could also hold two rows under two different addresses.
-- Collapse by owning account as well, with the same precedence.
with ranked as (
  select id,
         row_number() over (
           partition by user_id
           order by (status = 'approved') desc, updated_at desc, created_at desc, id desc
         ) as rn
    from public.volunteers
   where user_id is not null
),
losers as (select id from ranked where rn > 1)
insert into public.volunteers_duplicate_backup
select v.* from public.volunteers v join losers l on l.id = v.id;

with ranked as (
  select id,
         row_number() over (
           partition by user_id
           order by (status = 'approved') desc, updated_at desc, created_at desc, id desc
         ) as rn
    from public.volunteers
   where user_id is not null
)
delete from public.volunteers
 where id in (select id from ranked where rn > 1);

-- ----------------------------------------------------- 2. the invariants --
-- Case- and whitespace-insensitive, because "Bless@x.com " and "bless@x.com"
-- are the same mailbox and a plain unique(email) would let both through.
create unique index if not exists volunteers_email_unique
  on public.volunteers (lower(trim(email)));

-- One profile per account. Partial, because a profile submitted through the
-- public form before the person had an account legitimately has no owner yet.
create unique index if not exists volunteers_user_unique
  on public.volunteers (user_id)
  where user_id is not null;

-- ------------------------------------------------- 3. the atomic upsert --
-- The browser no longer decides whether this is a create or an update. The
-- function looks the caller up by auth.uid() and does the right thing, in one
-- statement, so two simultaneous saves cannot both insert.
--
-- Deliberately NOT settable by the caller: status, is_mentor, reviewed_at,
-- reviewed_by, review_note. A person editing their own profile must not be
-- able to approve themselves or award themselves mentor standing, the same
-- rule volunteers_guard_review_fields enforces on direct writes.
create or replace function public.save_my_volunteer_profile(
  p_full_name      text,
  p_email          text,
  p_country        text,
  p_institution    text default null,
  p_occupation     text default null,
  p_field_of_study text default null,
  p_bio            text default null,
  p_skills         text[] default '{}',
  p_interests      text[] default '{}',
  p_links          jsonb default '{}'::jsonb,
  p_motivation     text default null,
  p_availability   text default null,
  p_photo_path     text default null,
  p_consent_public boolean default false
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_email text := lower(trim(p_email));
  v_id    bigint;
  v_owner uuid;
begin
  if v_uid is null then
    raise exception 'Sign-in required';
  end if;

  if v_email is null or position('@' in v_email) < 2 then
    raise exception 'A valid email address is required';
  end if;

  if coalesce(trim(p_full_name), '') = '' then
    raise exception 'A name is required';
  end if;

  -- Serialise concurrent saves by the same account, so a double submit cannot
  -- race between the lookup and the insert.
  perform pg_advisory_xact_lock(hashtext('ayn_volunteer_profile:' || v_uid::text));

  -- 1. Their own profile, if they already have one.
  select id into v_id
    from public.volunteers
   where user_id = v_uid
   limit 1;

  -- 2. Otherwise a profile submitted under this address before they had an
  --    account. Claim it rather than creating a second one.
  if v_id is null then
    select id, user_id into v_id, v_owner
      from public.volunteers
     where lower(trim(email)) = v_email
     limit 1;

    if v_id is not null and v_owner is not null and v_owner <> v_uid then
      raise exception 'That email address already belongs to another account';
    end if;
  end if;

  if v_id is not null then
    update public.volunteers
       set full_name      = p_full_name,
           email          = p_email,
           country        = p_country,
           institution    = p_institution,
           occupation     = p_occupation,
           field_of_study = p_field_of_study,
           bio            = p_bio,
           skills         = coalesce(p_skills, '{}'),
           interests      = coalesce(p_interests, '{}'),
           links          = coalesce(p_links, '{}'::jsonb),
           motivation     = p_motivation,
           availability   = p_availability,
           photo_path     = p_photo_path,
           consent_public = coalesce(p_consent_public, false),
           user_id        = v_uid
     where id = v_id;

    return v_id;
  end if;

  insert into public.volunteers (
    user_id, full_name, email, country, institution, occupation,
    field_of_study, bio, skills, interests, links, motivation,
    availability, photo_path, consent_public, status, is_mentor
  ) values (
    v_uid, p_full_name, p_email, p_country, p_institution, p_occupation,
    p_field_of_study, p_bio, coalesce(p_skills, '{}'), coalesce(p_interests, '{}'),
    coalesce(p_links, '{}'::jsonb), p_motivation, p_availability, p_photo_path,
    coalesce(p_consent_public, false), 'pending', false
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.save_my_volunteer_profile(
  text, text, text, text, text, text, text, text[], text[], jsonb, text, text, text, boolean
) from public, anon;

grant execute on function public.save_my_volunteer_profile(
  text, text, text, text, text, text, text, text[], text[], jsonb, text, text, text, boolean
) to authenticated;

-- ------------------------------------------------------------- post-flight --
do $$
declare
  v_dupe_email int;
  v_dupe_user  int;
  v_backed_up  int;
  v_total      int;
begin
  select count(*) into v_dupe_email from (
    select 1 from public.volunteers group by lower(trim(email)) having count(*) > 1
  ) d;
  select count(*) into v_dupe_user from (
    select 1 from public.volunteers where user_id is not null
     group by user_id having count(*) > 1
  ) d;
  select count(*) into v_backed_up from public.volunteers_duplicate_backup;
  select count(*) into v_total from public.volunteers;

  if v_dupe_email > 0 or v_dupe_user > 0 then
    raise exception 'duplicates survived: by email %, by account %', v_dupe_email, v_dupe_user;
  end if;

  raise notice 'volunteers remaining: %', v_total;
  raise notice 'duplicate rows moved to volunteers_duplicate_backup: %', v_backed_up;
end $$;

commit;
