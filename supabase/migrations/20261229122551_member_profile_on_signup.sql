-- ==========================================================================
-- Every account has a member profile, from the moment it is created
-- ==========================================================================
-- Until now a row in public.members existed only once somebody had filled in
-- the Join form, because save_my_membership() was the only thing that wrote
-- one. Signing up created an account and a profile and nothing else, so the
-- Members page listed only the people who had gone on to the second step.
-- Most never did: they signed up, saw their name nowhere, and concluded the
-- site had not worked.
--
-- AYN's decision is that signing up IS having a member profile. The row is
-- therefore created with the account, and the Join form now completes and
-- pays for a profile that already exists rather than creating one.
--
-- What follows from that, all of it deliberate:
--
--   * country stops being required, because sign-up does not ask for one.
--     directory_member_countries() already skips blank countries, so the
--     filter does not gain an empty option.
--   * the directory shows a name and a photo for somebody who has filled in
--     nothing else. MemberCard already omits the fields that are missing.
--   * the membership team's list now includes every account. A free account
--     is the one with payment_status 'unpaid' that has never been submitted.
--   * hiding somebody is unchanged: status = 'rejected' is already outside
--     the directory's row filter.
--
-- Nothing here grants new access. list_directory_members() still projects the
-- same columns it always did; email, phone and every payment detail stay
-- unreachable.

-- --------------------------------------------------------------- 1. country
-- Sign-up asks for a name, an email and optionally a photo and a country.
-- A member who has not completed the Join form has no country, and that has
-- to be representable.
alter table public.members alter column country drop not null;

comment on column public.members.country is
  'Null until the member fills in the Join form. Sign-up may carry one if the '
  'person gave it, but it is not required to hold a profile.';

-- ------------------------------------------------- 2. one row per account --
-- An application submitted before the person had an account carries
-- user_id = null and is claimed by email. Claim those now, so the backfill
-- below cannot create a second row for the same person. Only rows whose
-- address matches exactly one account are claimed, and only where that
-- account does not already have a row.
with claimable as (
  select m.id as member_id,
         p.id as user_id,
         row_number() over (
           partition by p.id order by m.created_at desc, m.id desc
         ) as rn
    from public.members m
    join public.profiles p
      on lower(btrim(p.email)) = lower(btrim(m.email))
   where m.user_id is null
     and p.email is not null
     and not exists (select 1 from public.members m2 where m2.user_id = p.id)
)
update public.members m
   set user_id = c.user_id
  from claimable c
 where m.id = c.member_id
   and c.rn = 1;

-- One row per account is already enforced: members_user_unique, a partial
-- unique index on user_id, has been there since the membership-tiers
-- migration. The ON CONFLICT clauses below infer it, and no second index is
-- created here; two identical unique indexes would only cost every write.

-- --------------------------------------------- 3. the sign-up trigger -----
-- Creates the profile as before, and now the member row beside it.
--
-- The member insert is wrapped in its own block on purpose. This trigger runs
-- inside the INSERT on auth.users, so anything that raises here aborts the
-- sign-up and the person cannot create an account at all. A directory row
-- that failed to appear is a cosmetic problem; a sign-up that raises is the
-- problem this whole change exists to fix. So it warns and carries on, and
-- ensure_my_profile() heals the row on the person's next sign-in.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_photo   text := nullif(btrim(new.raw_user_meta_data ->> 'photo_path'), '');
  v_name    text := nullif(btrim(new.raw_user_meta_data ->> 'full_name'), '');
  v_country text := nullif(btrim(new.raw_user_meta_data ->> 'country'), '');
begin
  -- user_metadata is attacker-controlled, so a photo already claimed by
  -- anybody is dropped rather than re-pointed.
  if v_photo is not null and (
       exists (select 1 from public.profiles    where photo_path = v_photo)
    or exists (select 1 from public.members     where photo_path = v_photo)
    or exists (select 1 from public.volunteers  where photo_path = v_photo)
  ) then
    v_photo := null;
  end if;

  insert into public.profiles (id, email, full_name, photo_path, community_opt_in)
  values (
    new.id,
    new.email,
    v_name,
    v_photo,
    coalesce((new.raw_user_meta_data ->> 'community_opt_in')::boolean, false)
  )
  on conflict (id) do nothing;

  begin
    if new.email is not null and position('@' in new.email) > 1 then
      insert into public.members (user_id, full_name, email, country, photo_path)
      values (
        new.id,
        -- full_name is NOT NULL. An account made without a name still needs a
        -- profile, so fall back to the local part of the address.
        coalesce(v_name, split_part(new.email, '@', 1)),
        new.email,
        v_country,
        v_photo
      )
      on conflict (user_id) where user_id is not null do nothing;
    end if;
  exception when others then
    raise warning 'handle_new_user: no member row for %: %', new.id, sqlerrm;
  end;

  return new;
end;
$$;

-- --------------------------------------------- 4. the healing path --------
-- ensure_my_profile() exists for an account whose trigger did not fire. It
-- has to carry the same two rows across, or a healed account is missing from
-- the directory for good.
create or replace function public.ensure_my_profile()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.profiles;
  v_uid  uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Sign-in required';
  end if;

  insert into public.profiles (id, email, full_name, community_opt_in)
  select u.id,
         u.email,
         nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
         coalesce((u.raw_user_meta_data ->> 'community_opt_in')::boolean, false)
    from auth.users u
   where u.id = v_uid
  on conflict (id) do nothing;

  insert into public.members (user_id, full_name, email, country, photo_path)
  select p.id,
         coalesce(nullif(btrim(p.full_name), ''), split_part(p.email, '@', 1)),
         p.email,
         nullif(btrim(u.raw_user_meta_data ->> 'country'), ''),
         p.photo_path
    from public.profiles p
    join auth.users u on u.id = p.id
   where p.id = v_uid
     and p.email is not null
     and position('@' in p.email) > 1
  on conflict (user_id) where user_id is not null do nothing;

  select * into result from public.profiles p where p.id = v_uid;
  return result;
end;
$$;

revoke execute on function public.ensure_my_profile() from public, anon;
grant execute on function public.ensure_my_profile() to authenticated;

-- ------------------------------------------------- 5. the accounts already
-- Everybody who signed up before this migration and never reached the Join
-- form. They are exactly the people the change is for.
insert into public.members (user_id, full_name, email, photo_path)
select p.id,
       coalesce(nullif(btrim(p.full_name), ''), split_part(p.email, '@', 1)),
       p.email,
       p.photo_path
  from public.profiles p
  left join public.members m on m.user_id = p.id
 where m.id is null
   and p.email is not null
   and position('@' in p.email) > 1
on conflict (user_id) where user_id is not null do nothing;

-- --------------------------------------------------------- 6. the new rule
comment on function public.list_directory_members(text, text, text, int, int) is
  'The member directory and its three filtered views, in one call. Definer '
  'because the designation booleans need members joined to volunteers on '
  'user_id, which is granted to nobody. Rows: every member profile except the '
  'ones AYN has turned down or withdrawn (status = rejected). Since '
  '20261229 a profile exists from sign-up, so this lists every account; the '
  'paid badge, not presence, is what registration buys.';
