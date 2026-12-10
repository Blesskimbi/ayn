-- ============================================================================
-- Account avatars: let anyone who registers set a profile picture, including
-- during sign-up, without disturbing the application/approval workflow.
--
-- What already existed, and is therefore NOT duplicated
-- ----------------------------------------------------
--   public.members.photo_path     the photo on a membership application
--   public.volunteers.photo_path  the photo published in the ambassador
--                                 directory once an administrator approves it
--   storage bucket `member-photos`  private, 5 MB, image/jpeg|png|webp only
--
-- Those two columns belong to *applications*. They are governed by the review
-- workflow: a photo on an unapproved application must stay invisible, and an
-- approved one becomes public. That is deliberate and is left exactly as it
-- is.
--
-- What was missing is an *account* picture. Someone who registers but has not
-- applied to be an ambassador has nowhere to put one, and the sign-up form
-- has no row to write to yet — public.profiles is created by a trigger at the
-- moment the account is created. Hence one new column, on profiles.
--
-- The two are related, not duplicated: the ambassador form offers the account
-- picture as its starting point, and publishing still depends on approval.
--
-- Visibility
-- ----------
-- An account picture is private to its owner and to membership staff. It
-- never becomes public on its own. What the public directory shows is
-- volunteers.photo_path on an approved, consented profile — unchanged.
-- ============================================================================

-- --------------------------------------------------------------- column --
alter table public.profiles
  add column if not exists photo_path text;

comment on column public.profiles.photo_path is
  'Object name in the member-photos bucket. The account''s own picture: '
  'private to the owner and to membership staff. Publishing a picture in the '
  'ambassador directory is volunteers.photo_path, which the approval '
  'workflow governs.';

-- public.profiles already carries `grant select, update ... to authenticated`
-- at table level, so the new column inherits it, and the existing
-- "profiles: owner updates own" policy already pins writes to auth.uid().
-- Nothing is widened here.

-- ------------------------------------------------------- read permission --
-- Adds exactly one clause: the owner may read their own account picture.
-- Everything else is untouched, including the rule that an unapproved
-- application's photo stays invisible to the public.
create or replace function private.can_read_member_photo(p_name text)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select
    -- staff reviewing an application, whatever its status
    (select private.can_manage_members())
    -- published: approved and the person opted in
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
    -- NEW: the account picture, readable by its owner only. Deliberately no
    -- public branch: an avatar does not become visible because someone was
    -- approved, only the directory photo does.
    or exists (
      select 1 from public.profiles p
      where p.photo_path = p_name
        and p.id = (select auth.uid())
    );
$$;

revoke execute on function private.can_read_member_photo(text) from public;
grant execute on function private.can_read_member_photo(text) to anon, authenticated;

-- ---------------------------------------------------- replace permission --
-- Being able to see a picture is not permission to overwrite it; this stays
-- the narrower test. One clause added, same shape as above.
create or replace function private.owns_member_photo(p_name text)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.volunteers v
    where v.photo_path = p_name
      and v.user_id = (select auth.uid())
  ) or exists (
    select 1 from public.members m
    where m.photo_path = p_name
      and m.user_id = (select auth.uid())
  ) or exists (
    select 1 from public.profiles p
    where p.photo_path = p_name
      and p.id = (select auth.uid())
  );
$$;

revoke execute on function private.owns_member_photo(text) from public, anon;
grant execute on function private.owns_member_photo(text) to authenticated;

-- ------------------------------------------- adopt a picture at sign-up --
-- The sign-up form uploads the picture before the account exists (the
-- bucket's INSERT policy already allows that — the public membership form at
-- /join depends on it) and passes the object name in the sign-up metadata.
-- This trigger copies it onto the new profile row.
--
-- raw_user_meta_data is attacker-controlled, so the path is adopted only if
-- nothing else already claims it. Object names are random UUIDs, so guessing
-- one is impractical; this closes the case where someone knows a path anyway
-- and tries to attach another person's picture to their own account in order
-- to read it.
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

  insert into public.profiles (id, email, full_name, photo_path)
  values (
    new.id,
    new.email,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    v_photo
  )
  on conflict (id) do nothing;

  return new;
end;
$$;
