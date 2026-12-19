-- ============================================================================
-- Two kinds of belonging: a free account, and paid official membership.
--
-- The problem this fixes
-- ----------------------
-- Until now the site had one undifferentiated idea of "joining":
--
--   * /signup created a free account and immediately offered the ambassador
--     profile form, so anyone who registered could apply to represent AYN
--   * /join took a membership application from signed-out visitors, free of
--     charge, and an administrator approved it
--
-- Neither step involved money, so there was no such thing as an *official*
-- member, and nothing separated someone who had merely created a login from
-- someone who had registered and paid. AYN needs three distinct states:
--
--   1. General community   free account, free WhatsApp community. No fee.
--   2. Registered member    official membership. Requires a registration fee,
--                           paid and then verified by the membership team.
--   3. Volunteer            an ambassador. Open only to registered members.
--
-- What is NOT changed, deliberately
-- ---------------------------------
--   * the WhatsApp community itself. One invite link already exists in
--     app/src/data/content.js and is rendered by <WhatsAppCta>; the dashboard
--     reuses that exact link. No second group, no second column.
--   * public.volunteers keeps its shape, its directory, its review workflow
--     and its one-profile-per-person invariant. The only change is a
--     precondition on who may create one.
--   * roles in public.profiles. Membership is not authorisation: a paid
--     member is still role 'member'. Mixing the two would mean every payment
--     verification was also a privilege grant.
--
-- So this migration adds columns to two existing tables and the functions to
-- drive them. No table is created, none is rewritten, nothing is dropped.
--
-- Money note
-- ----------
-- There is no payment gateway in this stack and no server to host a webhook.
-- Payment is therefore *declared* by the member (channel + transaction
-- reference + optional receipt image) and *verified* by a human on the
-- membership team, which is the same review shape the rest of the site
-- already uses. The columns are named for the fact, not the channel, so a
-- gateway can later write to them from a webhook without a second schema.
--
-- Nothing here lets a member move their own payment past 'submitted'.
-- ============================================================================

begin;

-- ==========================================================================
-- 1. The free tier: a general-community opt-in on the account itself
-- ==========================================================================
-- A checkbox at the end of the sign-up form. It records a choice; it grants
-- nothing and costs nothing. The WhatsApp invite is shown on the dashboard
-- to anyone signed in who has opted in, and the link is the same public one
-- that already sits in the top bar.
alter table public.profiles
  add column if not exists community_opt_in boolean not null default false;

comment on column public.profiles.community_opt_in is
  'Ticked "Join the AYN General Community" on sign-up, or later from the '
  'dashboard. Free. Not membership: an official member is a row in '
  'public.members with payment_status = ''verified''.';

-- public.profiles already carries `grant select, update ... to authenticated`
-- at table level, so the new column inherits both, and the existing
-- "profiles: owner updates own" policy still pins writes to auth.uid().
-- Nothing is widened.

-- The choice is made on the sign-up form, before the account exists, so it
-- travels in the sign-up metadata and the existing trigger adopts it. Unlike
-- photo_path this value is harmless if forged: the worst an attacker can do
-- to their own account is opt it in to a public WhatsApp link.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_photo text := nullif(trim(new.raw_user_meta_data ->> 'photo_path'), '');
begin
  if v_photo is not null and (
       exists (select 1 from public.profiles    where photo_path = v_photo)
    or exists (select 1 from public.members     where photo_path = v_photo)
    or exists (select 1 from public.volunteers  where photo_path = v_photo)
  ) then
    v_photo := null;   -- already claimed by someone else
  end if;

  insert into public.profiles (id, email, full_name, photo_path, community_opt_in)
  values (
    new.id,
    new.email,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    v_photo,
    coalesce((new.raw_user_meta_data ->> 'community_opt_in')::boolean, false)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- ensure_my_profile() heals an account whose trigger did not fire. It must
-- carry the same column across, or a healed account silently loses the
-- choice it made at sign-up.
create or replace function public.ensure_my_profile()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare result public.profiles;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign-in required';
  end if;

  insert into public.profiles (id, email, full_name, community_opt_in)
  select u.id,
         u.email,
         nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
         coalesce((u.raw_user_meta_data ->> 'community_opt_in')::boolean, false)
    from auth.users u
   where u.id = (select auth.uid())
  on conflict (id) do nothing;

  select * into result from public.profiles p where p.id = (select auth.uid());
  return result;
end;
$$;

revoke execute on function public.ensure_my_profile() from public, anon;
grant execute on function public.ensure_my_profile() to authenticated;

-- ==========================================================================
-- 2. The paid tier: payment state on the membership application
-- ==========================================================================
-- public.members already models the application and its review. What it had
-- no vocabulary for was money, so the fee lands here rather than in a second
-- table that would have to be kept in step with this one.
--
--   payment_status  unpaid -> submitted -> verified
--                                       \-> rejected -> submitted (retry)
alter table public.members
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_method text,
  add column if not exists payment_reference text,
  add column if not exists payment_amount numeric(12, 2),
  add column if not exists payment_currency text,
  add column if not exists payment_proof_path text,
  add column if not exists payment_submitted_at timestamptz,
  add column if not exists paid_at timestamptz,
  add column if not exists payment_verified_by uuid references auth.users (id) on delete set null,
  add column if not exists payment_note text;

alter table public.members drop constraint if exists members_payment_status_check;
alter table public.members add constraint members_payment_status_check
  check (payment_status in ('unpaid', 'submitted', 'verified', 'rejected'));

create index if not exists members_payment_status_idx
  on public.members (payment_status);
create index if not exists members_payment_verified_by_idx
  on public.members (payment_verified_by);

comment on column public.members.payment_status is
  'unpaid: registered, fee not yet declared. submitted: member declared a '
  'payment, awaiting the membership team. verified: fee confirmed, this is '
  'an official AYN member. rejected: the team could not match the reference.';
comment on column public.members.paid_at is
  'When the membership team confirmed the fee. Null until then, whatever the '
  'member has declared.';
comment on column public.members.payment_proof_path is
  'Optional receipt screenshot, an object in the private member-photos '
  'bucket. Same bucket as applicant photos: private, 5 MB, images only.';

-- Payment detail is strictly staff-and-owner. These columns must never join
-- the set that public.member_directory can reach, so revoke explicitly
-- rather than trusting the table-level grant to have stayed narrow.
revoke all (payment_status, payment_method, payment_reference, payment_amount,
            payment_currency, payment_proof_path, payment_submitted_at,
            paid_at, payment_verified_by, payment_note)
  on public.members from anon, authenticated;

-- One membership per account. Partial, because applications submitted under
-- the old anonymous form legitimately have no owner yet; those are claimed by
-- save_my_membership() when the person signs in with the same address.
create unique index if not exists members_user_unique
  on public.members (user_id)
  where user_id is not null;

-- --------------------------------------------------------- the invariant --
-- Grants alone already stop a member writing these columns (authenticated
-- holds no UPDATE on public.members at all), but money is worth a second
-- line. This is the members counterpart of volunteers_guard_review_fields.
create or replace function public.guard_member_payment_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Staff may set anything here; that is what reviewing means.
  if (select private.can_manage_members()) then
    return new;
  end if;

  -- No authenticated identity at all means a migration, a seed or the SQL
  -- editor, running as the service role, which is outside this model. The
  -- Data API never reaches this branch: anon and authenticated hold no
  -- UPDATE grant on public.members and no UPDATE policy admits them.
  if (select auth.uid()) is null then
    return new;
  end if;

  -- The one transition an owner may make themselves: declaring a payment,
  -- for review. Not to 'verified', and never for someone else's row.
  if new.payment_status is distinct from old.payment_status then
    if not (
      old.user_id = (select auth.uid())
      and old.payment_status in ('unpaid', 'rejected')
      and new.payment_status = 'submitted'
    ) then
      raise exception 'Only the membership team may change payment status';
    end if;
  end if;

  if new.paid_at             is distinct from old.paid_at
     or new.payment_verified_by is distinct from old.payment_verified_by
     or new.payment_note        is distinct from old.payment_note
     or new.status             is distinct from old.status
     or new.reviewed_at        is distinct from old.reviewed_at
     or new.reviewed_by        is distinct from old.reviewed_by
     or new.review_note        is distinct from old.review_note then
    raise exception 'Only the membership team may change membership or payment review fields';
  end if;

  return new;
end;
$$;

drop trigger if exists members_guard_payment_fields on public.members;
create trigger members_guard_payment_fields
  before update on public.members
  for each row execute function public.guard_member_payment_fields();

revoke execute on function public.guard_member_payment_fields()
  from public, anon, authenticated;

-- ---------------------------------------------- registration needs a login --
-- Official membership is now an act of a known account: it attaches to a
-- person, it carries a fee, and the member has to be able to come back and
-- see where their payment stands. An anonymous insert can do none of that,
-- so the old "anyone may apply" policy is replaced rather than widened.
--
-- The free path that policy used to serve has not disappeared; it has become
-- /signup, which costs nothing and is still open to everyone.
drop policy if exists "members: public may apply" on public.members;

create policy "members: signed-in may register"
  on public.members for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and payment_status = 'unpaid'
    and paid_at is null
    and payment_verified_by is null
    and reviewed_at is null
    and reviewed_by is null
  );

-- Writes go through save_my_membership() and submit_my_membership_payment(),
-- both definer; this policy is what admits the owner's own row if a future
-- code path writes directly, and the trigger above still governs what of it
-- may change.
drop policy if exists "members: owner updates own" on public.members;
create policy "members: owner updates own"
  on public.members for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ==========================================================================
-- 3. Who counts as an official member
-- ==========================================================================
-- One predicate, in `private` so it is unreachable over the Data API, used by
-- the volunteer guard below and readable by the dashboard through
-- my_membership(). Membership is approved *and* paid: either alone is not it.
create or replace function private.is_paid_member(p_uid uuid default null)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
      from public.members m
     where m.user_id = coalesce(p_uid, (select auth.uid()))
       and m.status = 'approved'
       and m.payment_status = 'verified'
  );
$$;

revoke execute on function private.is_paid_member(uuid) from public, anon;
grant execute on function private.is_paid_member(uuid) to authenticated;

comment on function private.is_paid_member(uuid) is
  'True for an official AYN member: membership approved and registration fee '
  'verified. The precondition for volunteering.';

-- ==========================================================================
-- 4. Member self-service
-- ==========================================================================
-- Reading your own membership. Same reasoning as my_volunteer_profile():
-- `authenticated` holds no grant on user_id, email, phone or the payment
-- columns, so a client select naming them fails before RLS is consulted.
-- One row, not a set: members_user_unique makes that true.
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
           (m.status = 'approved' and m.payment_status = 'verified'),
           m.created_at
      from public.members m
     where m.user_id = (select auth.uid())
     limit 1;
end;
$$;

revoke execute on function public.my_membership() from public, anon;
grant execute on function public.my_membership() to authenticated;

-- ------------------------------------------------- register for membership --
-- Create or update the caller's own membership registration, in one call,
-- with the insert/update decision made from auth.uid() rather than from
-- component state. Deliberately the same shape as save_my_volunteer_profile,
-- for the same reason: deciding it in the browser is what produced duplicate
-- ambassador profiles in production.
--
-- Not parameters, and so not settable by the registrant: status,
-- payment_status, paid_at, and every review field.
create or replace function public.save_my_membership(
  p_full_name      text,
  p_email          text,
  p_country        text,
  p_phone          text default null,
  p_institution    text default null,
  p_field_of_study text default null,
  p_bio            text default null,
  p_interests      text[] default '{}',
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
  if coalesce(trim(p_country), '') = '' then
    raise exception 'A country is required';
  end if;

  -- Serialise concurrent saves by the same account so a double submit cannot
  -- race between the lookup and the insert.
  perform pg_advisory_xact_lock(hashtext('ayn_membership:' || v_uid::text));

  select id into v_id
    from public.members
   where user_id = v_uid
   limit 1;

  -- An application submitted under this address before the person had an
  -- account, from the old anonymous form. Claim it, keeping whatever review
  -- and payment state it already carries, rather than starting a second one.
  if v_id is null then
    select id, user_id into v_id, v_owner
      from public.members
     where lower(trim(email)) = v_email
     order by created_at desc
     limit 1;

    if v_id is not null and v_owner is not null and v_owner <> v_uid then
      raise exception 'That email address already belongs to another account';
    end if;
  end if;

  if v_id is not null then
    update public.members
       set full_name      = p_full_name,
           email          = p_email,
           country        = p_country,
           phone          = p_phone,
           institution    = p_institution,
           field_of_study = p_field_of_study,
           bio            = p_bio,
           interests      = coalesce(p_interests, '{}'),
           photo_path     = coalesce(p_photo_path, photo_path),
           consent_public = coalesce(p_consent_public, false),
           user_id        = v_uid
     where id = v_id;

    return v_id;
  end if;

  insert into public.members (
    user_id, full_name, email, country, phone, institution, field_of_study,
    bio, interests, photo_path, consent_public, status, payment_status
  ) values (
    v_uid, p_full_name, p_email, p_country, p_phone, p_institution,
    p_field_of_study, p_bio, coalesce(p_interests, '{}'), p_photo_path,
    coalesce(p_consent_public, false), 'pending', 'unpaid'
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.save_my_membership(
  text, text, text, text, text, text, text, text[], text, boolean
) from public, anon;
grant execute on function public.save_my_membership(
  text, text, text, text, text, text, text, text[], text, boolean
) to authenticated;

-- ------------------------------------------------------- declare a payment --
-- The member says what they paid and how. This records a claim; it is not
-- the money arriving, and it deliberately cannot reach 'verified'.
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

  update public.members
     set payment_status       = 'submitted',
         payment_method       = p_method,
         payment_reference    = p_reference,
         payment_amount       = p_amount,
         payment_currency     = p_currency,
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

-- ---------------------------------------------- opt in or out of WhatsApp --
-- A one-column update the owner is already allowed to make through the
-- "profiles: owner updates own" policy. It exists as a function only so the
-- dashboard has one obvious call, and so the value can never be confused
-- with a membership field.
create or replace function public.set_my_community_opt_in(p_opt_in boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign-in required';
  end if;

  update public.profiles
     set community_opt_in = coalesce(p_opt_in, false)
   where id = (select auth.uid());

  return coalesce(p_opt_in, false);
end;
$$;

revoke execute on function public.set_my_community_opt_in(boolean) from public, anon;
grant execute on function public.set_my_community_opt_in(boolean) to authenticated;

-- ==========================================================================
-- 5. Volunteering requires paid membership
-- ==========================================================================
-- The precondition is added to the existing upsert rather than to the UI,
-- because the UI is not where rules live. Everything else about this function
-- is unchanged from 20261211140000; only the guard at the top is new.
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

  -- NEW: only an official member may volunteer. Checked here and not only in
  -- the dashboard, so the rule holds for any caller.
  --
  -- An existing ambassador is exempt: these profiles predate paid membership
  -- and some are published in the directory. Locking their owners out of
  -- editing their own profile would be a regression dressed as a rule, and
  -- withdrawing an ambassador is what admin_review_volunteer is for.
  if not (select private.is_paid_member(v_uid))
     and not exists (select 1 from public.volunteers where user_id = v_uid) then
    raise exception
      'Volunteering is open to registered members. Complete your membership registration and have your fee confirmed first.';
  end if;

  if v_email is null or position('@' in v_email) < 2 then
    raise exception 'A valid email address is required';
  end if;

  if coalesce(trim(p_full_name), '') = '' then
    raise exception 'A name is required';
  end if;

  perform pg_advisory_xact_lock(hashtext('ayn_volunteer_profile:' || v_uid::text));

  select id into v_id
    from public.volunteers
   where user_id = v_uid
   limit 1;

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

-- ==========================================================================
-- 6. The membership team's side
-- ==========================================================================
-- admin_list_members gains the payment columns. The return type changes, so
-- this is a drop and recreate rather than a replace; the grant is reissued
-- below exactly as it was.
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
           (m.user_id is not null),
           m.created_at
      from public.members m
     where p_status is null or m.status = p_status
     order by (m.payment_status = 'submitted') desc, m.created_at desc;
end;
$$;

revoke execute on function public.admin_list_members(text) from public, anon;
grant execute on function public.admin_list_members(text) to authenticated;

-- ------------------------------------------------------- verify a payment --
-- One decision, one click. Confirming the fee is what makes somebody an
-- official member, so it approves the membership in the same statement,
-- rather than leaving the team to remember a second step that the member's
-- dashboard depends on.
--
-- A suspended membership is left suspended: confirming a payment is not a
-- route back in for an account that was withdrawn.
create or replace function public.admin_verify_member_payment(
  p_id bigint,
  p_verified boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not (select private.can_manage_members()) then
    raise exception 'Membership management access required';
  end if;

  select status into v_status from public.members where id = p_id;
  if v_status is null then
    raise exception 'No member with id %', p_id;
  end if;

  if p_verified then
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
    update public.members
       set payment_status      = 'rejected',
           paid_at             = null,
           payment_verified_by = (select auth.uid()),
           payment_note        = coalesce(p_note, payment_note)
     where id = p_id;
  end if;
end;
$$;

revoke execute on function public.admin_verify_member_payment(bigint, boolean, text)
  from public, anon;
grant execute on function public.admin_verify_member_payment(bigint, boolean, text)
  to authenticated;

-- ---------------------------------------------- receipts are staff-readable --
-- Payment proofs live in member-photos alongside applicant photos. The
-- existing read predicate already admits staff to everything in that bucket
-- and an owner to objects their own rows point at; this adds the receipt
-- column to the owner's branch so a member can see what they uploaded.
create or replace function private.can_read_member_photo(p_name text)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select
    (select private.can_manage_members())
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
    )
    or exists (
      select 1 from public.profiles p
      where p.photo_path = p_name
        and p.id = (select auth.uid())
    )
    -- NEW: a payment receipt, readable by the member who uploaded it.
    -- Deliberately no public branch: a receipt never becomes visible because
    -- a membership was approved.
    or exists (
      select 1 from public.members m
      where m.payment_proof_path = p_name
        and m.user_id = (select auth.uid())
    );
$$;

revoke execute on function private.can_read_member_photo(text) from public;
grant execute on function private.can_read_member_photo(text) to anon, authenticated;

-- ============================================================================
-- post-flight
-- ============================================================================
do $$
declare
  v_dupe   int;
  v_members int;
  v_paid    int;
begin
  select count(*) into v_dupe from (
    select 1 from public.members where user_id is not null
     group by user_id having count(*) > 1
  ) d;
  if v_dupe > 0 then
    raise exception 'members still hold % account(s) with more than one membership', v_dupe;
  end if;

  select count(*) into v_members from public.members;
  select count(*) into v_paid from public.members where payment_status = 'verified';

  raise notice 'memberships: %, of which fee-verified: %', v_members, v_paid;
  raise notice 'existing memberships are unpaid by default; none was silently promoted';
end $$;

commit;
