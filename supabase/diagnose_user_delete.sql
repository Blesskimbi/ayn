-- ============================================================================
-- "Database error deleting user" — find out what is actually blocking it.
--
-- Paste into: Supabase Dashboard → SQL Editor → New query → Run.
-- READ ONLY. This changes nothing.
--
-- Deliberately ONE statement. The SQL editor only shows the last result set,
-- so a script of several queries silently throws away everything but the tail.
--
-- The dashboard swallows the real Postgres message. Deleting an auth.users row
-- fails when something references it that is not set up to let go: a foreign
-- key with NO ACTION or RESTRICT, or a trigger that raises. Every foreign key
-- in AYN's own schema is CASCADE or SET NULL, so the cause is almost certainly
-- in a schema we do not own — usually storage.objects.owner, which points at
-- auth.users and in many projects has no ON DELETE action at all.
--
-- Read the output top down: anything in the first block marked BLOCKS DELETE
-- is the problem.
-- ============================================================================

with fixtures as (
  select id, email from auth.users where email like '%@ayn.test'
),

-- Every foreign key pointing at auth.users, anywhere in the database.
fks as (
  select
    case con.confdeltype when 'a' then 1 when 'r' then 1 else 3 end as sort,
    'foreign key'::text                                             as kind,
    con.conrelid::regclass::text                                    as object,
    att.attname::text                                               as part,
    case con.confdeltype
      when 'a' then 'NO ACTION  <-- BLOCKS DELETE'
      when 'r' then 'RESTRICT   <-- BLOCKS DELETE'
      when 'c' then 'CASCADE    (row goes too)'
      when 'n' then 'SET NULL   (row stays, link cleared)'
      when 'd' then 'SET DEFAULT'
    end::text                                                       as note
  from pg_constraint con
  join lateral unnest(con.conkey) with ordinality as k(attnum, ord) on true
  join pg_attribute att
    on att.attrelid = con.conrelid
   and att.attnum   = k.attnum
  where con.contype  = 'f'
    and con.confrelid = 'auth.users'::regclass
),

-- What the fixture accounts own in storage. These are FILES, not fixtures:
-- anything uploaded while signed in as admin@ayn.test is real AYN content and
-- must be kept. Ownership gets detached, the object stays.
owned as (
  select
    2                                                 as sort,
    'storage objects'::text                           as kind,
    o.bucket_id::text                                 as object,
    count(*)::text                                    as part,
    'owned by a fixture account - keep the files'::text as note
  from storage.objects o
  join fixtures f on f.id = o.owner
  group by o.bucket_id
),

-- Triggers that can refuse a write. A foreign key set to SET NULL turns a
-- user deletion into an UPDATE on the referencing table, and a BEFORE UPDATE
-- trigger there can reject it — which is what actually produced "Database
-- error deleting user" here, via volunteers_guard_review_fields. Triggers on
-- auth.users alone are not enough to look at.
trgs as (
  select
    4                                                 as sort,
    'trigger'::text                                   as kind,
    (t.tgrelid::regclass::text || '.' || t.tgname)    as object,
    (case when t.tgtype::int & 2 > 0 then 'BEFORE ' else 'AFTER ' end ||
     case
       when t.tgtype::int & 4  > 0 then 'INSERT'
       when t.tgtype::int & 8  > 0 then 'DELETE'
       when t.tgtype::int & 16 > 0 then 'UPDATE'
       else 'multiple'
     end)::text                                       as part,
    (case when pg_get_functiondef(pr.oid) ilike '%raise exception%'
          then 'CAN BLOCK WRITES - ' else '' end ||
     case t.tgenabled when 'O' then 'enabled' else 'disabled' end)::text as note
  from pg_trigger t
  join pg_proc pr on pr.oid = t.tgfoid
  join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
  where not t.tgisinternal
    and (t.tgrelid = 'auth.users'::regclass or n.nspname = 'public')
),

-- How many fixture accounts are left to remove.
summary as (
  select
    0                                   as sort,
    'fixture accounts'::text            as kind,
    'auth.users'::text                  as object,
    count(*)::text                      as part,
    'still present (expect 7 before cleanup, 0 after)'::text as note
  from fixtures
)

select kind, object, part, note
from (
  select * from summary
  union all select * from fks
  union all select * from owned
  union all select * from trgs
) rows
order by sort, object;
