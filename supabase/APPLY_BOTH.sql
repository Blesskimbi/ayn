-- ==========================================================================
-- AYN: both pending migrations, in order, as one script
-- ==========================================================================
-- Paste this whole file into the Supabase SQL editor and run it once.
--
-- It is the exact contents of these two migration files, in the order they
-- must run, wrapped in a single transaction so a failure anywhere rolls the
-- whole thing back and leaves the database as it is now:
--
--   1. supabase/migrations/20261221100000_membership_instalments.sql
--   2. supabase/migrations/20261221110000_member_designations.sql
--
-- Order matters. The second one's admin_list_members() and my_membership()
-- select m.payment_paid_total, which the first one adds. Running the second
-- on its own is what produces:
--
--   ERROR: column m.payment_paid_total does not exist
--
-- Running this file instead of `supabase db push` does not confuse the CLI:
-- push records applied migrations in supabase_migrations.schema_migrations,
-- and the final statement below inserts both version numbers so a later
-- `db push` knows they are already applied and skips them.
-- ==========================================================================

begin;

-- ==========================================================================
-- Paying the registration fee in two instalments
-- ==========================================================================
-- The fee is 5,000 FCFA, and AYN now lets a member pay it as two instalments
-- of 2,500 FCFA. The old model could not express that: payment_status went
-- unpaid -> submitted -> verified, so the moment the team confirmed the
-- first 2,500 the member became a fully paid member, and until it did the
-- member could not declare the second payment at all.
--
-- What this migration adds:
--
--   payment_status 'part_paid'   some of the fee is confirmed, not all of it.
--                                A member may declare another payment from
--                                here, and only from here, 'unpaid' or
--                                'rejected'.
--
--   payment_paid_total           what the team has actually confirmed, in
--                                payment_currency. The running total, not the
--                                last declaration.
--
--   payment_instalments          an append-only log of each confirmed
--                                instalment, so the second payment does not
--                                erase the first one's reference. Written
--                                only by admin_verify_member_payment().
--
-- Deliberately NOT stored here: the fee itself, and whether a given total
-- settles it. The amount lives in data/content.js (membershipFee), AYN
-- changes it there, and the membership team says whether a payment settles
-- the fee when they confirm it. Putting the price in the database would mean
-- two places to change it and a migration every time it moved.
--
-- The invariant the rest of the app rests on is unchanged:
--
--   an official AYN member is status 'approved' AND payment_status 'verified'
--
-- 'part_paid' is not membership. member_directory, the volunteer gate and
-- my_membership().is_paid_member all test for 'verified', so a part-paid
-- member gains nothing until the full fee is in.

-- ------------------------------------------------------------- columns --
alter table public.members
  add column if not exists payment_paid_total numeric(12, 2) not null default 0,
  add column if not exists payment_instalments jsonb not null default '[]'::jsonb;

alter table public.members drop constraint if exists members_payment_status_check;
alter table public.members add constraint members_payment_status_check
  check (payment_status in ('unpaid', 'submitted', 'part_paid', 'verified', 'rejected'));

alter table public.members drop constraint if exists members_payment_paid_total_check;
alter table public.members add constraint members_payment_paid_total_check
  check (payment_paid_total >= 0);

alter table public.members drop constraint if exists members_payment_instalments_check;
alter table public.members add constraint members_payment_instalments_check
  check (jsonb_typeof(payment_instalments) = 'array');

comment on column public.members.payment_status is
  'unpaid: registered, fee not yet declared. submitted: member declared a '
  'payment, awaiting the membership team. part_paid: the team confirmed an '
  'instalment but the fee is not settled, so the member may declare the '
  'next one. verified: fee settled in full, this is an official AYN member. '
  'rejected: the team could not match the reference.';
comment on column public.members.payment_paid_total is
  'Sum of the instalments the membership team has confirmed, in '
  'payment_currency. Set only by admin_verify_member_payment().';
comment on column public.members.payment_instalments is
  'Append-only log of confirmed instalments, newest last. Each entry is '
  '{amount, currency, method, reference, confirmed_at, confirmed_by}. Exists '
  'so a second declaration cannot erase the first payment''s reference.';

-- Payment detail stays strictly staff-and-owner: these two join that set.
revoke all (payment_paid_total, payment_instalments)
  on public.members from anon, authenticated;

-- ------------------------------------------------------- the invariant --
-- Same guard as before, with two changes: an owner may declare a payment
-- from 'part_paid' as well, and the two new columns are team-only.
create or replace function public.guard_member_payment_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select private.can_manage_members()) then
    return new;
  end if;

  if (select auth.uid()) is null then
    return new;
  end if;

  -- The one transition an owner may make themselves: declaring a payment,
  -- for review. Not to 'verified', and never for someone else's row.
  -- 'part_paid' is in the from-set because that is exactly the state a
  -- member is in when the next instalment is due.
  if new.payment_status is distinct from old.payment_status then
    if not (
      old.user_id = (select auth.uid())
      and old.payment_status in ('unpaid', 'rejected', 'part_paid')
      and new.payment_status = 'submitted'
    ) then
      raise exception 'Only the membership team may change payment status';
    end if;
  end if;

  if new.paid_at              is distinct from old.paid_at
     or new.payment_verified_by  is distinct from old.payment_verified_by
     or new.payment_note         is distinct from old.payment_note
     or new.payment_paid_total   is distinct from old.payment_paid_total
     or new.payment_instalments  is distinct from old.payment_instalments
     or new.status              is distinct from old.status
     or new.reviewed_at         is distinct from old.reviewed_at
     or new.reviewed_by         is distinct from old.reviewed_by
     or new.review_note         is distinct from old.review_note then
    raise exception 'Only the membership team may change membership or payment review fields';
  end if;

  return new;
end;
$$;

revoke execute on function public.guard_member_payment_fields()
  from public, anon, authenticated;

-- ------------------------------------------------------ declare a payment --
-- Unchanged in shape. What changes is which states it may be called from:
-- 'part_paid' is now one of them, because the second instalment is declared
-- the same way as the first.
create or replace function public.submit_my_membership_payment(
  p_method     text,
  p_reference  text,
  p_amount     numeric default null,
  p_currency   text default null,
  p_proof_path text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_id      bigint;
  v_current text;
begin
  if v_uid is null then
    raise exception 'Sign-in required';
  end if;
  if coalesce(trim(p_method), '') = '' then
    raise exception 'Tell us how you paid';
  end if;
  if coalesce(trim(p_reference), '') = '' then
    raise exception 'A transaction reference is required so the team can match your payment';
  end if;
  if p_amount is not null and p_amount <= 0 then
    raise exception 'The amount paid must be more than zero';
  end if;

  select id, payment_status into v_id, v_current
    from public.members
   where user_id = v_uid
   limit 1;

  if v_id is null then
    raise exception 'Complete your membership registration first';
  end if;
  if v_current = 'verified' then
    raise exception 'Your registration fee is already confirmed';
  end if;
  if v_current = 'submitted' then
    raise exception 'A payment is already with the membership team for checking';
  end if;

  -- The declaration columns hold the payment currently under review, and
  -- payment_instalments holds the ones already confirmed, so overwriting
  -- them here loses nothing.
  update public.members
     set payment_status       = 'submitted',
         payment_method       = p_method,
         payment_reference    = p_reference,
         payment_amount       = p_amount,
         payment_currency     = coalesce(p_currency, payment_currency),
         payment_proof_path   = coalesce(p_proof_path, payment_proof_path),
         payment_submitted_at = now()
   where id = v_id;

  return 'submitted';
end;
$$;

revoke execute on function public.submit_my_membership_payment(
  text, text, numeric, text, text
) from public, anon;
grant execute on function public.submit_my_membership_payment(
  text, text, numeric, text, text
) to authenticated;

-- ------------------------------------------------------ the member's view --
-- my_membership() gains the two new columns. The return type changes, so it
-- is dropped and recreated; the grant is reissued below exactly as it was.
drop function if exists public.my_membership();

create or replace function public.my_membership()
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
  photo_path text,
  status text,
  review_note text,
  reviewed_at timestamptz,
  payment_status text,
  payment_method text,
  payment_reference text,
  payment_amount numeric,
  payment_currency text,
  payment_proof_path text,
  payment_submitted_at timestamptz,
  paid_at timestamptz,
  payment_note text,
  payment_paid_total numeric,
  payment_instalments jsonb,
  is_paid_member boolean,
  created_at timestamptz
)
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign-in required';
  end if;

  return query
    select m.id, m.full_name, m.email, m.country, m.phone, m.institution,
           m.field_of_study, m.bio, m.interests, m.consent_public,
           m.photo_path, m.status, m.review_note, m.reviewed_at,
           m.payment_status, m.payment_method, m.payment_reference,
           m.payment_amount, m.payment_currency, m.payment_proof_path,
           m.payment_submitted_at, m.paid_at, m.payment_note,
           m.payment_paid_total, m.payment_instalments,
           (m.status = 'approved' and m.payment_status = 'verified'),
           m.created_at
      from public.members m
     where m.user_id = (select auth.uid())
     limit 1;
end;
$$;

revoke execute on function public.my_membership() from public, anon;
grant execute on function public.my_membership() to authenticated;

-- ------------------------------------------------------- the team's view --
-- admin_list_members gains the same two columns, same drop-and-recreate.
drop function if exists public.admin_list_members(text);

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
  payment_status text,
  payment_method text,
  payment_reference text,
  payment_amount numeric,
  payment_currency text,
  payment_proof_path text,
  payment_submitted_at timestamptz,
  paid_at timestamptz,
  payment_note text,
  payment_paid_total numeric,
  payment_instalments jsonb,
  has_account boolean,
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
           m.photo_path, m.review_note, m.reviewed_at,
           m.payment_status, m.payment_method, m.payment_reference,
           m.payment_amount, m.payment_currency, m.payment_proof_path,
           m.payment_submitted_at, m.paid_at, m.payment_note,
           m.payment_paid_total, m.payment_instalments,
           (m.user_id is not null),
           m.created_at
      from public.members m
     where p_status is null or m.status = p_status
     order by (m.payment_status = 'submitted') desc, m.created_at desc;
end;
$$;

revoke execute on function public.admin_list_members(text) from public, anon;
grant execute on function public.admin_list_members(text) to authenticated;

-- ------------------------------------------------------- confirm a payment --
-- One extra decision for the team: does this payment settle the fee?
--
--   p_verified = true,  p_settles_fee = true   the fee is paid in full. Same
--     as before: 'verified', paid_at set, the membership approved.
--   p_verified = true,  p_settles_fee = false  this instalment has arrived but
--     the fee is not settled: 'part_paid'. The amount is added to
--     payment_paid_total and logged, and the member is sent back to the
--     payment step to declare the next instalment. Not a member yet.
--   p_verified = false                          unchanged: 'rejected'.
--
-- p_settles_fee defaults to true, so every existing caller that passes two
-- or three arguments keeps the behaviour it had.
--
-- A suspended membership is left suspended: confirming a payment is not a
-- route back in for an account that was withdrawn.
create or replace function public.admin_verify_member_payment(
  p_id          bigint,
  p_verified    boolean,
  p_note        text default null,
  p_settles_fee boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status     text;
  v_pay_status text;
  v_amount     numeric;
  v_currency   text;
  v_method     text;
  v_reference  text;
begin
  if not (select private.can_manage_members()) then
    raise exception 'Membership management access required';
  end if;

  select status, payment_status, payment_amount, payment_currency,
         payment_method, payment_reference
    into v_status, v_pay_status, v_amount, v_currency, v_method, v_reference
    from public.members
   where id = p_id;

  if v_status is null then
    raise exception 'No member with id %', p_id;
  end if;

  if not p_verified then
    update public.members
       set payment_status      = 'rejected',
           paid_at             = null,
           payment_verified_by = (select auth.uid()),
           payment_note        = coalesce(p_note, payment_note)
     where id = p_id;
    return;
  end if;

  -- Confirming an instalment. Log it before deciding the status, so the
  -- record of what arrived is the same either way.
  --
  -- A re-confirmation of an already-'verified' row would double-count, so
  -- the total and the log only move while there is a declaration in flight.
  if v_pay_status = 'submitted' then
    update public.members
       set payment_paid_total = payment_paid_total + coalesce(v_amount, 0),
           payment_instalments = payment_instalments || jsonb_build_object(
             'amount',       v_amount,
             'currency',     v_currency,
             'method',       v_method,
             'reference',    v_reference,
             'confirmed_at', now(),
             'confirmed_by', (select auth.uid())
           )
     where id = p_id;
  end if;

  if p_settles_fee then
    update public.members
       set payment_status      = 'verified',
           paid_at             = coalesce(paid_at, now()),
           payment_verified_by = (select auth.uid()),
           payment_note        = coalesce(p_note, payment_note),
           status              = case when v_status = 'suspended'
                                      then v_status else 'approved' end,
           reviewed_at         = now(),
           reviewed_by         = (select auth.uid())
     where id = p_id;
  else
    -- Part paid is not membership, so status, paid_at and the review fields
    -- are deliberately left where they are.
    update public.members
       set payment_status      = 'part_paid',
           payment_verified_by = (select auth.uid()),
           payment_note        = coalesce(p_note, payment_note)
     where id = p_id;
  end if;
end;
$$;

revoke execute on function public.admin_verify_member_payment(bigint, boolean, text, boolean)
  from public, anon;
grant execute on function public.admin_verify_member_payment(bigint, boolean, text, boolean)
  to authenticated;

-- The three-argument signature is dropped rather than kept beside the new
-- one: with p_note defaulting to null on both, a three-argument call would
-- match either and Postgres would refuse it as ambiguous. Nothing is lost,
-- because a client that passes three arguments resolves to the function
-- above and gets p_settles_fee's default, which is the old behaviour.
drop function if exists public.admin_verify_member_payment(bigint, boolean, text);

-- ==========================================================================
-- Members, Ambassadors and Volunteers: one profile, two designations
-- ==========================================================================
-- See docs/superpowers/specs/2026-12-21-member-designations-design.md.
--
-- The structure AYN asked for:
--
--   * one account is one profile is one member
--   * free vs registered (the 5,000 FCFA fee) is an axis of its own
--   * Ambassador is a designation AYN grants to an existing member
--   * Volunteer is a designation AYN grants to an existing member
--   * the two are independent: both, either, or neither
--   * /members shows all members; /ambassadors and /volunteers are filtered
--     views of the same profiles, not separate membership systems
--
-- What was actually in the way
-- ----------------------------
-- public.volunteers already models a designation correctly: one row per
-- user_id, granted by review, carrying the extra fields that role needs. The
-- problem was never its shape, it was that the interface called it
-- "Ambassador" while a second, unrelated ambassador concept lived in
-- public.leadership with no account behind it. So "ambassador" named two
-- things and "volunteer" named none.
--
-- This migration therefore does NOT touch public.volunteers. It is the
-- Volunteer designation, which is what its own copy always described:
-- facilitating sessions, mentoring, design and writing, coordinating cohorts.
-- Existing rows keep their photos, bios and links and stay in their directory.
--
-- What it adds is the Ambassador designation, which did not exist on an
-- account at all, and one read path that can show both designations on a
-- member's card.
--
-- Additive only. No table is dropped, no row is rewritten, no column is
-- removed, and the registration, payment and approval paths are untouched.


-- ==========================================================================
-- 1. The Ambassador designation
-- ==========================================================================
-- On public.members, not public.profiles: profiles.role holds a single value
-- and drives staff authorisation, so it cannot carry two designations at
-- once, and a designation is not a permission.
alter table public.members
  add column if not exists is_ambassador boolean not null default false;

create index if not exists members_is_ambassador_idx
  on public.members (is_ambassador) where is_ambassador;

comment on column public.members.is_ambassador is
  'AYN''s official representative in this member''s country. Granted by the '
  'membership team through admin_set_member_ambassador(), never applied for, '
  'and deliberately independent of payment_status and of any volunteer '
  'profile: a member may be an ambassador, a volunteer, both or neither.';

-- Staff-only, like every other review field. The owner may not set it.
revoke all (is_ambassador) on public.members from anon, authenticated;

-- ==========================================================================
-- 2. The owner still cannot write a review field
-- ==========================================================================
-- Same guard as the instalments migration left it, with is_ambassador added
-- to the set an owner may not change.
create or replace function public.guard_member_payment_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select private.can_manage_members()) then
    return new;
  end if;

  if (select auth.uid()) is null then
    return new;
  end if;

  -- The one transition an owner may make themselves: declaring a payment,
  -- for review. Not to 'verified', and never for someone else's row.
  if new.payment_status is distinct from old.payment_status then
    if not (
      old.user_id = (select auth.uid())
      and old.payment_status in ('unpaid', 'rejected', 'part_paid')
      and new.payment_status = 'submitted'
    ) then
      raise exception 'Only the membership team may change payment status';
    end if;
  end if;

  if new.paid_at              is distinct from old.paid_at
     or new.payment_verified_by  is distinct from old.payment_verified_by
     or new.payment_note         is distinct from old.payment_note
     or new.payment_paid_total   is distinct from old.payment_paid_total
     or new.payment_instalments  is distinct from old.payment_instalments
     or new.is_ambassador        is distinct from old.is_ambassador
     or new.status              is distinct from old.status
     or new.reviewed_at         is distinct from old.reviewed_at
     or new.reviewed_by         is distinct from old.reviewed_by
     or new.review_note         is distinct from old.review_note then
    raise exception 'Only the membership team may change membership or payment review fields';
  end if;

  return new;
end;
$$;

revoke execute on function public.guard_member_payment_fields()
  from public, anon, authenticated;

-- ------------------------------------------------- granting the designation
create or replace function public.admin_set_member_ambassador(
  p_id bigint,
  p_is boolean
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
  if not exists (select 1 from public.members where id = p_id) then
    raise exception 'No member with id %', p_id;
  end if;

  update public.members set is_ambassador = coalesce(p_is, false) where id = p_id;
end;
$$;

revoke execute on function public.admin_set_member_ambassador(bigint, boolean)
  from public, anon;
grant execute on function public.admin_set_member_ambassador(bigint, boolean)
  to authenticated;

-- ==========================================================================
-- 3. One read path for all three directories
-- ==========================================================================
-- A member's card has to show both designations, which means reading
-- public.members and public.volunteers together. They join on user_id, and
-- user_id is granted to nobody: it is an auth.users id and has no business
-- being public. public.member_directory is security_invoker precisely so that
-- members RLS stays load-bearing, so it cannot do that join without first
-- granting the join key away.
--
-- So the combined read is a SECURITY DEFINER function with its row filter
-- written out in full, which is the pattern the rest of this schema already
-- uses wherever a read needs more than one table. It projects only the
-- columns member_directory already exposed, plus four booleans. email, phone,
-- institution, every payment detail and user_id itself stay unreachable.
--
-- public.member_directory is left exactly as it is. Nothing is taken away.
--
-- Rows: every member profile except the ones AYN has turned down or
-- withdrawn. Pending members are included deliberately, because paid status
-- is a badge here, not the price of admission, and consent_public is not
-- consulted, because appearing in the directory is now part of being a
-- registered member rather than a box to tick.
create or replace function public.list_directory_members(
  p_search      text default null,
  p_country     text default null,
  p_designation text default null,   -- null | 'ambassador' | 'volunteer' | 'mentor'
  p_limit       int  default 12,
  p_offset      int  default 0
)
returns table (
  id bigint,
  full_name text,
  country text,
  field_of_study text,
  bio text,
  photo_path text,
  is_paid boolean,
  is_ambassador boolean,
  is_volunteer boolean,
  is_mentor boolean,
  volunteer_id bigint,
  total_count bigint
)
language sql
security definer
stable
set search_path = ''
as $$
  with base as (
    select
      m.id,
      m.full_name,
      m.country,
      m.field_of_study,
      m.bio,
      m.photo_path,
      (m.status = 'approved' and m.payment_status = 'verified') as is_paid,
      m.is_ambassador,
      (v.id is not null)                                        as is_volunteer,
      coalesce(v.is_mentor, false)                              as is_mentor,
      v.id                                                      as volunteer_id
    from public.members m
    left join public.volunteers v
      on v.user_id = m.user_id
     and v.user_id is not null
     and v.status = 'approved'
     and v.consent_public
    where m.status in ('pending', 'approved')
  ),
  filtered as (
    select * from base b
    where (
            p_search is null or btrim(p_search) = ''
            or b.full_name      ilike '%' || btrim(p_search) || '%'
            or b.field_of_study ilike '%' || btrim(p_search) || '%'
          )
      and (p_country is null or btrim(p_country) = '' or b.country = p_country)
      and (
            p_designation is null
            or (p_designation = 'ambassador' and b.is_ambassador)
            or (p_designation = 'volunteer'  and b.is_volunteer)
            or (p_designation = 'mentor'     and b.is_mentor)
          )
  )
  select f.id, f.full_name, f.country, f.field_of_study, f.bio, f.photo_path,
         f.is_paid, f.is_ambassador, f.is_volunteer, f.is_mentor,
         f.volunteer_id,
         (select count(*) from filtered) as total_count
    from filtered f
   order by f.is_ambassador desc, f.is_paid desc, f.full_name asc
   limit greatest(coalesce(p_limit, 12), 1)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke execute on function public.list_directory_members(text, text, text, int, int)
  from public;
grant execute on function public.list_directory_members(text, text, text, int, int)
  to anon, authenticated;

comment on function public.list_directory_members(text, text, text, int, int) is
  'The member directory and its two filtered views, in one call. Definer '
  'because the designation booleans need members joined to volunteers on '
  'user_id, which is granted to nobody. Projects only the columns '
  'member_directory already exposed, plus the four badges.';

-- Countries present in that directory, for its filter. Same row rule as
-- above, so the dropdown cannot offer a country that returns nothing.
create or replace function public.directory_member_countries()
returns table (country text)
language sql
security definer
stable
set search_path = ''
as $$
  select distinct m.country
    from public.members m
   where m.status in ('pending', 'approved')
     and coalesce(btrim(m.country), '') <> ''
   order by 1;
$$;

revoke execute on function public.directory_member_countries() from public;
grant execute on function public.directory_member_countries() to anon, authenticated;

-- ==========================================================================
-- 4. The membership team's and the member's own views gain the designation
-- ==========================================================================
-- Both return types change, so both are dropped and recreated; the grants are
-- reissued below exactly as they were. Everything else about them is the
-- instalments migration's version, unchanged.
drop function if exists public.admin_list_members(text);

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
  payment_status text,
  payment_method text,
  payment_reference text,
  payment_amount numeric,
  payment_currency text,
  payment_proof_path text,
  payment_submitted_at timestamptz,
  paid_at timestamptz,
  payment_note text,
  payment_paid_total numeric,
  payment_instalments jsonb,
  is_ambassador boolean,
  has_account boolean,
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
           m.photo_path, m.review_note, m.reviewed_at,
           m.payment_status, m.payment_method, m.payment_reference,
           m.payment_amount, m.payment_currency, m.payment_proof_path,
           m.payment_submitted_at, m.paid_at, m.payment_note,
           m.payment_paid_total, m.payment_instalments,
           m.is_ambassador,
           (m.user_id is not null),
           m.created_at
      from public.members m
     where p_status is null or m.status = p_status
     order by (m.payment_status = 'submitted') desc, m.created_at desc;
end;
$$;

revoke execute on function public.admin_list_members(text) from public, anon;
grant execute on function public.admin_list_members(text) to authenticated;

drop function if exists public.my_membership();

create or replace function public.my_membership()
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
  photo_path text,
  status text,
  review_note text,
  reviewed_at timestamptz,
  payment_status text,
  payment_method text,
  payment_reference text,
  payment_amount numeric,
  payment_currency text,
  payment_proof_path text,
  payment_submitted_at timestamptz,
  paid_at timestamptz,
  payment_note text,
  payment_paid_total numeric,
  payment_instalments jsonb,
  is_ambassador boolean,
  is_paid_member boolean,
  created_at timestamptz
)
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign-in required';
  end if;

  return query
    select m.id, m.full_name, m.email, m.country, m.phone, m.institution,
           m.field_of_study, m.bio, m.interests, m.consent_public,
           m.photo_path, m.status, m.review_note, m.reviewed_at,
           m.payment_status, m.payment_method, m.payment_reference,
           m.payment_amount, m.payment_currency, m.payment_proof_path,
           m.payment_submitted_at, m.paid_at, m.payment_note,
           m.payment_paid_total, m.payment_instalments,
           m.is_ambassador,
           (m.status = 'approved' and m.payment_status = 'verified'),
           m.created_at
      from public.members m
     where m.user_id = (select auth.uid())
     limit 1;
end;
$$;

revoke execute on function public.my_membership() from public, anon;
grant execute on function public.my_membership() to authenticated;

-- ==========================================================================
-- Tell the CLI these two are already applied
-- ==========================================================================
-- Without this, the next `supabase db push` would try to run them again.
-- Re-running is mostly harmless, everything above is `if not exists` or
-- `create or replace`, but it would also fail on `drop function` ordering,
-- so the ledger is written here instead.
insert into supabase_migrations.schema_migrations (version)
values ('20261221100000'), ('20261221110000')
on conflict (version) do nothing;

commit;
