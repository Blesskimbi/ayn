# AYN — database

**Applied** to project `florlsabrjgzqfuztewb`. Six migrations, verified by
`supabase db advisors` and `rls_test.sql`.

## Current state

| Check | Result |
|---|---|
| Security advisors (warn+) | 5 — 4 intentional RPCs + 1 dashboard setting |
| Performance advisors (warn+) | 0 |
| `rls_test.sql` | 12/12 pass |
| `seed_verify.sql` | 11/11 pass |

Four warnings are the SECURITY DEFINER RPCs `authenticated` may call —
`admin_list_members`, `admin_review_member`, `my_member_application`,
`my_volunteer_application`. By design: each checks `is_admin()` or
`auth.uid()` in its body, so holding EXECUTE is not sufficient to use them.
The linter cannot see inside a function body.

The fifth is **Leaked Password Protection Disabled**, a project setting rather
than anything in SQL. Turn it on at Authentication → Providers → Password:
it checks new passwords against HaveIBeenPwned. Left for you — it changes
project auth behaviour.

## Commands

```bash
supabase db push                                  # apply migrations
supabase db advisors --linked --type security     # NOTE: --linked, or it hits local
supabase db query --linked -o json -f supabase/rls_test.sql   # verify access model
python supabase/check_sql.py                      # lint migrations before pushing
```

`--linked` matters: without it the CLI targets `127.0.0.1:54322` and fails
unless Docker is running.

## Migrations

| File | Contents |
|---|---|
| `*_core_schema` | 8 tables, indexes, constraints, triggers, RLS enabled |
| `*_rls_policies` | `private.is_admin()`, policies, directory view, grants |
| `*_storage_buckets` | 3 buckets, 12 storage policies |
| `*_harden_security` | fixes the 5 findings from the first advisor run |
| `*_grant_directory_filter_columns` | grants the 2 columns the view filters on |
| `*_tighten_table_grants` | revokes Supabase's blanket default grants |
| `*_consolidate_select_policies` | one SELECT policy per table per role |

## Access model

| Role | Can |
|---|---|
| `anon` | read published leadership/events/testimonials/posts + `member_directory`; insert applications and contact messages. Nothing else. |
| `authenticated` | the above, plus their own application row and their own profile |
| admin | everything; member PII only through the two admin RPCs |

Admin is `public.profiles.role = 'admin'`, checked by `private.is_admin()`.

## Three things worth knowing

**Supabase grants ALL on new public tables by default.** A fresh project ships
with `alter default privileges in schema public grant all on tables to anon,
authenticated`, so every table is born with SELECT/INSERT/UPDATE/DELETE for
both roles — `anon` had DELETE on `profiles`. RLS was blocking it, but that
left RLS as the only line of defence. `*_tighten_table_grants` revokes the lot
and re-grants the minimum.

*Still open for you to decide:* the default privilege itself is unchanged, so
any table created later (dashboard or migration) inherits the blanket grant
again. To stop that:

```sql
alter default privileges in schema public revoke all on tables from anon, authenticated;
```

The trade-off: new tables then return permission denied until granted
explicitly. Until it is applied, every migration that creates a table must
revoke the inherited grant itself.

**Member PII is protected by grants, not just policies.** `email`, `phone`,
`institution`, `review_note` and `reviewed_by` are granted to nobody.
`member_directory` is `security_invoker` over column-level grants, so a row
filter and a column filter both have to agree. Admin access to those columns
goes through `admin_list_members()`.

**Role lives in `public.profiles`, never `user_metadata`** — that field is
user-editable, so it is unsafe for authorisation. The `profiles_guard_role`
trigger blocks role changes from non-admins; the check cannot live in the
policy because querying `profiles` inside a `profiles` policy raises
"infinite recursion detected in policy".

## Seeded accounts

```bash
supabase db query --linked -f supabase/seed.sql           # seed (re-runnable)
supabase db query --linked -o json -f supabase/seed_verify.sql   # verify
```

7 accounts, all on `@ayn.test`, sharing one dev password recorded at the top
of `supabase/seed.sql`.

| Account | Role | State |
|---|---|---|
| `admin@ayn.test` | admin | — |
| `amara@` `kwame@` `ngozi@` `thandiwe@` | member | approved + consented → in directory |
| `yusuf@` | member | approved, **consent withheld** → hidden |
| `chidi@` | member | pending → in review queue |
| Fatima Bello | no account | pending, applied from the public form |

Plus 2 volunteer applications (1 approved, 1 pending). The spread is
deliberate — it exercises every RLS branch.

**Delete these before launch.** Anyone with the repo has the password.

```sql
delete from auth.users where email like '%@ayn.test';
```

### Promoting a real admin

`profiles.role` defaults to `member`, and `profiles_guard_role` blocks changes
from non-admins — so the first promotion must come from the SQL editor, which
runs as service role:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

## Not wired up yet

`app/src/lib/api.js` exists but no component imports it — forms still submit
nothing. That is Phase 4.
