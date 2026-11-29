-- ============================================================================
-- Let a member read their own application.
--
-- Found while verifying the seed: a signed-in member could not fetch their own
-- row. The RLS policy allows it, but a client has to filter with
-- `.eq('user_id', uid)`, and `user_id` is not a granted column — so PostgREST
-- returns "permission denied for table members" before RLS is ever consulted.
-- The granted columns also exclude email and phone, which a member portal
-- needs to show the applicant their own submission.
--
-- Granting `user_id` would expose the auth id of every directory member to
-- anyone signed in. A definer function keyed on auth.uid() gives the member
-- their own full row and nobody else's, matching how admin access works.
-- ============================================================================

create or replace function public.my_member_application()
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
           m.field_of_study, m.bio, m.interests, m.consent_public, m.status,
           m.photo_path, m.review_note, m.reviewed_at, m.created_at
    from public.members m
    where m.user_id = (select auth.uid())
    order by m.created_at desc;
end;
$$;

revoke execute on function public.my_member_application() from public, anon;
grant execute on function public.my_member_application() to authenticated;

-- Same gap on the volunteer side.
create or replace function public.my_volunteer_application()
returns table (
  id bigint,
  full_name text,
  email text,
  country text,
  skills text[],
  interests text[],
  motivation text,
  availability text,
  status text,
  review_note text,
  reviewed_at timestamptz,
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
    select v.id, v.full_name, v.email, v.country, v.skills, v.interests,
           v.motivation, v.availability, v.status, v.review_note,
           v.reviewed_at, v.created_at
    from public.volunteers v
    where v.user_id = (select auth.uid())
    order by v.created_at desc;
end;
$$;

revoke execute on function public.my_volunteer_application() from public, anon;
grant execute on function public.my_volunteer_application() to authenticated;
