-- ============================================================================
-- Administrative operations the dashboard needs but the schema could not express.
--
--   * 'suspended' as a real status, so an account can be withdrawn from the
--     directory without destroying the application record
--   * ambassadors, as a kind of leadership rather than a duplicate table
--   * editing a member's details, and controlling what of it is public
--   * assigning staff roles, restricted to super_admin
--   * the counters the overview actually asks for: country distribution,
--     upcoming events, recent activity
-- ============================================================================

-- ----------------------------------------------------------- suspension -----
-- An approved member who is suspended drops out of member_directory, because
-- the view and both SELECT policies test `status = 'approved'`. Nothing else
-- has to change for that to take effect.
alter table public.members drop constraint if exists members_status_check;
alter table public.members add constraint members_status_check
  check (status in ('pending', 'approved', 'rejected', 'suspended'));

alter table public.volunteers drop constraint if exists volunteers_status_check;
alter table public.volunteers add constraint volunteers_status_check
  check (status in ('pending', 'approved', 'rejected', 'suspended'));

-- ---------------------------------------------------------- ambassadors -----
-- The brief asks for ambassador management alongside leadership. They carry
-- the same fields and the same publication workflow, so this is a kind column
-- on the existing table rather than a second table with parallel policies.
alter table public.leadership
  add column if not exists kind text not null default 'leadership',
  add column if not exists responsibilities text,
  add column if not exists email text,
  add column if not exists updated_by uuid references auth.users (id) on delete set null;

alter table public.leadership drop constraint if exists leadership_kind_check;
alter table public.leadership add constraint leadership_kind_check
  check (kind in ('leadership', 'ambassador'));

create index if not exists leadership_kind_idx on public.leadership (kind, is_published, sort_order);

comment on column public.leadership.kind is
  'leadership = organisational team; ambassador = country representative. Same publication workflow, same policies.';

-- The public read policies filter on is_published only, so `kind` has to be
-- readable for the site to separate the two lists.
grant select (kind, responsibilities) on public.leadership to anon, authenticated;

-- --------------------------------------------------- editing a member ------
-- Admin reads of member PII already go through admin_list_members because the
-- columns are granted to no role; writes need the same treatment.
create or replace function public.admin_update_member(
  p_id bigint,
  p_full_name text,
  p_email text,
  p_country text,
  p_phone text default null,
  p_institution text default null,
  p_field_of_study text default null,
  p_bio text default null,
  p_interests text[] default null,
  p_consent_public boolean default null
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
  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'A name is required';
  end if;
  if p_email is null or position('@' in p_email) < 2 then
    raise exception 'A valid email address is required';
  end if;

  update public.members
     set full_name      = p_full_name,
         email          = p_email,
         country        = p_country,
         phone          = p_phone,
         institution    = p_institution,
         field_of_study = p_field_of_study,
         bio            = p_bio,
         interests      = coalesce(p_interests, interests),
         consent_public = coalesce(p_consent_public, consent_public)
   where id = p_id;

  if not found then
    raise exception 'No member with id %', p_id;
  end if;
end;
$$;

revoke execute on function public.admin_update_member(
  bigint, text, text, text, text, text, text, text, text[], boolean
) from public, anon;
grant execute on function public.admin_update_member(
  bigint, text, text, text, text, text, text, text, text[], boolean
) to authenticated;

-- Toggle a single member's public visibility without touching review state.
create or replace function public.admin_set_member_visibility(p_id bigint, p_public boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.can_manage_members()) then
    raise exception 'Membership management access required';
  end if;
  update public.members set consent_public = p_public where id = p_id;
end;
$$;

revoke execute on function public.admin_set_member_visibility(bigint, boolean) from public, anon;
grant execute on function public.admin_set_member_visibility(bigint, boolean) to authenticated;

-- ------------------------------------------------------ staff management ----
-- Listing staff needs auth.users for last_sign_in_at, which is not reachable
-- over the Data API at all. Definer, gated on is_super_admin().
create or replace function public.admin_list_staff()
returns table (
  id uuid,
  email text,
  full_name text,
  role text,
  created_at timestamptz,
  last_sign_in_at timestamptz
)
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  if not (select private.is_super_admin()) then
    raise exception 'Super administrator access required';
  end if;

  return query
    select p.id, p.email, p.full_name, p.role, p.created_at, u.last_sign_in_at
      from public.profiles p
      join auth.users u on u.id = p.id
     order by
       array_position(
         array['super_admin', 'admin', 'content_manager', 'membership_manager',
               'mentor', 'volunteer', 'member'],
         p.role
       ),
       p.created_at desc;
end;
$$;

revoke execute on function public.admin_list_staff() from public, anon;
grant execute on function public.admin_list_staff() to authenticated;

-- Role assignment. The guard trigger on public.profiles is the real
-- enforcement — this exists so the dashboard gets a clear error message and
-- so the check happens before the write rather than inside it.
create or replace function public.admin_set_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_super_admin()) then
    raise exception 'Super administrator access required';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'You cannot change your own role';
  end if;
  if p_role not in ('member', 'volunteer', 'mentor', 'membership_manager',
                    'content_manager', 'admin', 'super_admin') then
    raise exception 'Unknown role: %', p_role;
  end if;

  update public.profiles set role = p_role where id = p_user_id;

  if not found then
    raise exception 'No profile for user %', p_user_id;
  end if;
end;
$$;

revoke execute on function public.admin_set_role(uuid, text) from public, anon;
grant execute on function public.admin_set_role(uuid, text) to authenticated;

-- ------------------------------------------------- event registrations ------
create or replace function public.admin_list_event_registrations(p_event_id bigint default null)
returns table (
  id bigint,
  event_id bigint,
  event_title text,
  user_id uuid,
  full_name text,
  email text,
  note text,
  created_at timestamptz
)
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  if not (select private.is_staff()) then
    raise exception 'Administrator access required';
  end if;

  return query
    select a.id, a.event_id, e.title, a.user_id, p.full_name, p.email,
           a.note, a.created_at
      from public.event_attendance a
      join public.events e on e.id = a.event_id
      left join public.profiles p on p.id = a.user_id
     where p_event_id is null or a.event_id = p_event_id
     order by a.created_at desc;
end;
$$;

revoke execute on function public.admin_list_event_registrations(bigint) from public, anon;
grant execute on function public.admin_list_event_registrations(bigint) to authenticated;

-- ------------------------------------------------------------- overview -----
-- One round trip for every counter on the dashboard. Aggregates only, so any
-- staff role may read it; the per-record sections remain gated individually.
create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
security definer
stable
set search_path = ''
as $$
declare result jsonb;
begin
  if not (select private.is_staff()) then
    raise exception 'Administrator access required';
  end if;

  select jsonb_build_object(
    'members', jsonb_build_object(
      'total',     (select count(*) from public.members),
      'pending',   (select count(*) from public.members where status = 'pending'),
      'approved',  (select count(*) from public.members where status = 'approved'),
      'rejected',  (select count(*) from public.members where status = 'rejected'),
      'suspended', (select count(*) from public.members where status = 'suspended'),
      'public',    (select count(*) from public.members where status = 'approved' and consent_public),
      'last_30d',  (select count(*) from public.members where created_at > now() - interval '30 days')
    ),
    'volunteers', jsonb_build_object(
      'total',     (select count(*) from public.volunteers),
      'pending',   (select count(*) from public.volunteers where status = 'pending'),
      'approved',  (select count(*) from public.volunteers where status = 'approved'),
      'rejected',  (select count(*) from public.volunteers where status = 'rejected'),
      'suspended', (select count(*) from public.volunteers where status = 'suspended'),
      'mentors',   (select count(*) from public.volunteers where is_mentor),
      'public',    (select count(*) from public.volunteers where status = 'approved' and consent_public),
      'last_30d',  (select count(*) from public.volunteers where created_at > now() - interval '30 days')
    ),
    'ambassadors', jsonb_build_object(
      'total',     (select count(*) from public.leadership where kind = 'ambassador'),
      'published', (select count(*) from public.leadership where kind = 'ambassador' and is_published)
    ),
    'leadership', jsonb_build_object(
      'total',     (select count(*) from public.leadership where kind = 'leadership'),
      'published', (select count(*) from public.leadership where kind = 'leadership' and is_published)
    ),
    'events', jsonb_build_object(
      'total',     (select count(*) from public.events),
      'published', (select count(*) from public.events where status = 'published'),
      'upcoming',  (select count(*) from public.events
                     where status = 'published' and starts_at > now()),
      'registrations', (select count(*) from public.event_attendance)
    ),
    'posts', jsonb_build_object(
      'total',     (select count(*) from public.posts),
      'published', (select count(*) from public.posts where status = 'published')
    ),
    'testimonials', jsonb_build_object(
      'total',     (select count(*) from public.testimonials),
      'published', (select count(*) from public.testimonials where is_published)
    ),
    'messages', jsonb_build_object(
      'total',   (select count(*) from public.contact_messages),
      'pending', (select count(*) from public.contact_messages where not handled)
    ),
    'moderation', jsonb_build_object(
      'reviews_pending',  (select count(*) from public.reviews where status = 'pending'),
      'comments_pending', (select count(*) from public.post_comments where status = 'pending')
    ),
    -- Members and volunteers counted together, since "where are our people"
    -- is one question. Ordered by size, so the dashboard can take the top n.
    'countries', (
      select coalesce(jsonb_agg(c order by c.total desc, c.country), '[]'::jsonb)
        from (
          select country,
                 count(*) filter (where kind = 'member')    as members,
                 count(*) filter (where kind = 'volunteer') as volunteers,
                 count(*)                                   as total
            from (
              select country, 'member' as kind from public.members
               where status = 'approved' and country is not null
              union all
              select country, 'volunteer' from public.volunteers
               where status = 'approved' and country is not null
            ) people
           group by country
        ) c
    ),
    -- Applications per month for the last six, oldest first, so a sparkline
    -- can be drawn without a second query.
    'applications_by_month', (
      select coalesce(jsonb_agg(m order by m.month), '[]'::jsonb)
        from (
          select to_char(date_trunc('month', d), 'YYYY-MM') as month,
                 (select count(*) from public.members mm
                   where date_trunc('month', mm.created_at) = date_trunc('month', d)) as members,
                 (select count(*) from public.volunteers vv
                   where date_trunc('month', vv.created_at) = date_trunc('month', d)) as volunteers
            from generate_series(
                   date_trunc('month', now()) - interval '5 months',
                   date_trunc('month', now()),
                   interval '1 month'
                 ) d
        ) m
    )
  ) into result;

  return result;
end;
$$;

revoke execute on function public.admin_dashboard_stats() from public, anon;
grant execute on function public.admin_dashboard_stats() to authenticated;

-- ------------------------------------------------------- recent activity ----
-- A merged feed across the tables a staff member would want to notice. Names
-- only — no email or phone — so it is safe for any staff role to read.
create or replace function public.admin_recent_activity(p_limit integer default 20)
returns table (
  kind text,
  label text,
  detail text,
  status text,
  occurred_at timestamptz
)
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  if not (select private.is_staff()) then
    raise exception 'Administrator access required';
  end if;

  -- Columns are aliased in the first branch only; a UNION takes its names
  -- from there, and the ORDER BY below has to reference them.
  return query
    select * from (
      select 'member'::text       as kind,
             m.full_name          as label,
             m.country            as detail,
             m.status             as status,
             m.created_at         as occurred_at
        from public.members m
      union all
      select 'volunteer'::text, v.full_name, v.country, v.status, v.created_at
        from public.volunteers v
      union all
      select 'message'::text, c.name, coalesce(c.subject, 'Contact message'),
             case when c.handled then 'handled' else 'pending' end, c.created_at
        from public.contact_messages c
      union all
      select 'registration'::text, coalesce(p.full_name, 'Someone'), e.title,
             'registered'::text, a.created_at
        from public.event_attendance a
        join public.events e on e.id = a.event_id
        left join public.profiles p on p.id = a.user_id
    ) feed
    order by feed.occurred_at desc
    limit greatest(1, least(coalesce(p_limit, 20), 100));
end;
$$;

revoke execute on function public.admin_recent_activity(integer) from public, anon;
grant execute on function public.admin_recent_activity(integer) to authenticated;
