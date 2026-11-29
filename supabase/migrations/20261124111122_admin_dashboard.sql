-- ============================================================================
-- Admin dashboard support.
--
--   * admin_dashboard_stats()  — every counter in one round trip
--   * admin_list_contact_messages() / admin_mark_contact_handled()
--   * admin_moderate_review() / admin_moderate_comment()
--
-- Admins reach events, posts, testimonials and leadership through ordinary
-- table grants plus the existing RLS policies, so those need nothing new.
-- Members and volunteers go through RPCs because their PII columns are not
-- granted to any role.
-- ============================================================================

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
security definer
stable
set search_path = ''
as $$
declare result jsonb;
begin
  if not (select private.is_admin()) then
    raise exception 'Administrator access required';
  end if;

  select jsonb_build_object(
    'members', jsonb_build_object(
      'total',    (select count(*) from public.members),
      'pending',  (select count(*) from public.members where status = 'pending'),
      'approved', (select count(*) from public.members where status = 'approved'),
      'rejected', (select count(*) from public.members where status = 'rejected'),
      'public',   (select count(*) from public.members where status = 'approved' and consent_public)
    ),
    'volunteers', jsonb_build_object(
      'total',    (select count(*) from public.volunteers),
      'pending',  (select count(*) from public.volunteers where status = 'pending'),
      'approved', (select count(*) from public.volunteers where status = 'approved'),
      'rejected', (select count(*) from public.volunteers where status = 'rejected'),
      'mentors',  (select count(*) from public.volunteers where is_mentor),
      'public',   (select count(*) from public.volunteers where status = 'approved' and consent_public)
    ),
    'events', jsonb_build_object(
      'total',     (select count(*) from public.events),
      'published', (select count(*) from public.events where status = 'published')
    ),
    'posts', jsonb_build_object(
      'total',     (select count(*) from public.posts),
      'published', (select count(*) from public.posts where status = 'published')
    ),
    'testimonials', jsonb_build_object(
      'total',     (select count(*) from public.testimonials),
      'published', (select count(*) from public.testimonials where is_published)
    ),
    'leadership', jsonb_build_object(
      'total',     (select count(*) from public.leadership),
      'published', (select count(*) from public.leadership where is_published)
    ),
    'messages', jsonb_build_object(
      'total',   (select count(*) from public.contact_messages),
      'pending', (select count(*) from public.contact_messages where not handled)
    ),
    'moderation', jsonb_build_object(
      'reviews_pending',  (select count(*) from public.reviews where status = 'pending'),
      'comments_pending', (select count(*) from public.post_comments where status = 'pending')
    )
  ) into result;

  return result;
end;
$$;

revoke execute on function public.admin_dashboard_stats() from public, anon;
grant execute on function public.admin_dashboard_stats() to authenticated;

-- ------------------------------------------------------- contact messages --
create or replace function public.admin_list_contact_messages(p_handled boolean default null)
returns setof public.contact_messages
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Administrator access required';
  end if;
  return query
    select * from public.contact_messages c
     where p_handled is null or c.handled = p_handled
     order by c.created_at desc;
end;
$$;

create or replace function public.admin_mark_contact_handled(p_id bigint, p_handled boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Administrator access required';
  end if;
  update public.contact_messages set handled = p_handled where id = p_id;
end;
$$;

revoke execute on function public.admin_list_contact_messages(boolean) from public, anon;
revoke execute on function public.admin_mark_contact_handled(bigint, boolean) from public, anon;
grant execute on function public.admin_list_contact_messages(boolean) to authenticated;
grant execute on function public.admin_mark_contact_handled(bigint, boolean) to authenticated;

-- ------------------------------------------------------------- moderation --
create or replace function public.admin_moderate_review(p_id bigint, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Administrator access required';
  end if;
  if p_status not in ('pending', 'published', 'rejected') then
    raise exception 'Invalid status: %', p_status;
  end if;
  update public.reviews set status = p_status where id = p_id;
end;
$$;

create or replace function public.admin_moderate_comment(p_id bigint, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Administrator access required';
  end if;
  if p_status not in ('pending', 'published', 'rejected') then
    raise exception 'Invalid status: %', p_status;
  end if;
  update public.post_comments set status = p_status where id = p_id;
end;
$$;

revoke execute on function public.admin_moderate_review(bigint, text) from public, anon;
revoke execute on function public.admin_moderate_comment(bigint, text) from public, anon;
grant execute on function public.admin_moderate_review(bigint, text) to authenticated;
grant execute on function public.admin_moderate_comment(bigint, text) to authenticated;
