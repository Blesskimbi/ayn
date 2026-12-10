-- ============================================================================
-- "Database error deleting user" — find out what is actually blocking it.
--
-- Paste into: Supabase Dashboard → SQL Editor → New query → Run.
-- READ ONLY. This changes nothing.
--
-- The dashboard swallows the real Postgres message. Deleting an auth.users row
-- fails when something references it that is not set up to let go: a foreign
-- key with NO ACTION or RESTRICT, or a trigger that raises. Every foreign key
-- in AYN's own schema is CASCADE or SET NULL, so the cause is almost certainly
-- in a schema we do not own — usually storage.objects.owner, which points at
-- auth.users and in many projects has no ON DELETE action at all.
-- ============================================================================

-- ---------------------------------------------------------------- 1 of 3 ---
-- Every foreign key pointing at auth.users, and whether it blocks a delete.
-- Anything listed as "BLOCKS DELETE" is the problem.
select
  con.conrelid::regclass::text as referencing_table,
  att.attname::text            as column_name,
  case con.confdeltype
    when 'a' then 'NO ACTION  <-- BLOCKS DELETE'
    when 'r' then 'RESTRICT   <-- BLOCKS DELETE'
    when 'c' then 'CASCADE    (row goes too)'
    when 'n' then 'SET NULL   (row stays, link cleared)'
    when 'd' then 'SET DEFAULT'
  end                          as on_delete
from pg_constraint con
join lateral unnest(con.conkey) with ordinality as k(attnum, ord) on true
join pg_attribute att
  on att.attrelid = con.conrelid
 and att.attnum   = k.attnum
where con.contype = 'f'
  and con.confrelid = 'auth.users'::regclass
order by
  case con.confdeltype when 'a' then 0 when 'r' then 0 else 1 end,
  referencing_table;

-- ---------------------------------------------------------------- 2 of 3 ---
-- What the fixture accounts own in storage. These are FILES, not fixtures:
-- if anyone uploaded a real event photo or article image while signed in as
-- admin@ayn.test, it is owned by that account and must NOT be deleted.
select
  o.bucket_id,
  count(*) as objects_owned_by_fixture_accounts
from storage.objects o
join auth.users u on u.id = o.owner
where u.email like '%@ayn.test'
group by o.bucket_id
order by o.bucket_id;

-- ---------------------------------------------------------------- 3 of 3 ---
-- Triggers on auth.users. AYN adds exactly one, AFTER INSERT. Anything else
-- that fires on DELETE is worth a look.
select tgname as trigger_name,
       case
         when tgtype::int & 4  > 0 then 'INSERT'
         when tgtype::int & 8  > 0 then 'DELETE'
         when tgtype::int & 16 > 0 then 'UPDATE'
       end as fires_on,
       tgenabled as enabled
from pg_trigger
where tgrelid = 'auth.users'::regclass
  and not tgisinternal;
