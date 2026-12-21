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

begin;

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

commit;
