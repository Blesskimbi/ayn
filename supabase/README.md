# AYN: database

**Applied** to project `florlsabrjgzqfuztewb`, through
`20261218130000`. Verified by `supabase db advisors` and `rls_test.sql`.

## Current state

*Measured 2026-12-18, after `*_membership_tiers`.*

| Check | Result |
|---|---|
| Security advisors (warn+) | 26: 25 intentional RPCs + 1 dashboard setting |
| Performance advisors (warn+) | 0 — "No issues found" |
| `rls_test.sql` | 15/15 pass |
| `seed_verify.sql` | 11/11 pass (not re-run since the demo content was removed) |
| Local vs remote migration history | in step, every version on both sides |

The 25 are every SECURITY DEFINER RPC `authenticated` may call: the fifteen
`admin_*` functions, and `ensure_my_profile`, `my_member_application`,
`my_membership`, `my_volunteer_application`, `my_volunteer_profile`,
`save_my_membership`, `save_my_volunteer_profile`,
`set_my_community_opt_in` and `submit_my_membership_payment`.

By design, and the count growing is not itself a finding: each one checks
`private.is_admin()`, `private.can_manage_members()` or `auth.uid()` in its
own body, so holding EXECUTE is never sufficient to use it. The linter cannot
see inside a function body. What would be a finding is a definer function
whose body checks *nothing*; there is none.

The 26th is **Leaked Password Protection Disabled**, a project setting rather
than anything in SQL. Turn it on at Authentication → Providers → Password:
it checks new passwords against HaveIBeenPwned. Left for you, it changes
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
| `*_read_own_volunteer_profile` | `my_volunteer_profile()`. Recovered from production, see below |
| `*_membership_tiers` | free community opt-in, paid membership + payment verification, volunteering gated on paid membership |
| `*_drop_redundant_member_update_policy` | removes an unreachable policy the migration above added |

### Migration history was repaired on 2026-12-18

The local directory and the remote history had drifted, and `supabase db push`
refused to run anything at all until it was reconciled. Recorded here because
the repair rewrote the history table, and because of what it turned up.

What was wrong: three migrations had been applied under version labels that
did not match their filenames, `remove_demo_content` had been applied by hand
and never recorded (confirmed: zero `%@ayn.test` rows remained), and
`read_own_volunteer_profile` was **running in production with no file in this
repo**. That last one defines `public.my_volunteer_profile()`, which
`app/src/lib/api.js` calls on every visit to the ambassador form, so a rebuild
from these files alone would have produced a database the app could not use.

What was done:

1. `20261211125822_read_own_volunteer_profile.sql` was read back verbatim from
   `supabase_migrations.schema_migrations` and committed. It carries a header
   saying so; do not reformat it, its only job is to match production.
2. The four genuinely-applied local files were marked `applied`, and the three
   duplicate remote labels `reverted`. Both commands touch only the history
   table: no schema, no data.
3. `supabase db push` then applied `*_membership_tiers` alone, confirmed by
   `--dry-run` first. Nothing re-ran.

```bash
supabase migration repair --status applied 20261130122655 20261210120000     20261211090000 20261211140000 20261211125822
supabase migration repair --status reverted 20261130122733 20261210214105 20261211125520
supabase db push --linked --dry-run   # read the plan, then drop --dry-run
```

`supabase migration list --linked` now shows every version on both sides.

**The lesson worth keeping:** applying SQL through the dashboard, or renaming a
migration after pushing it, is what produced this. Both are easy to do and
leave no trace until the next push fails. Prefer `supabase db push`, and treat
a history mismatch as something to read before repairing, not after.

## Access model

| Role | Can |
|---|---|
| `anon` | read published leadership/events/testimonials/posts + `member_directory`; insert volunteer applications and contact messages. Nothing else. **Membership registration is no longer open to `anon`:** it carries a fee and must attach to an account. |
| `authenticated` | the above, plus their own application row and their own profile. Official membership and payment columns only through `my_membership()`. |
| admin | everything; member PII only through the two admin RPCs |

Admin is `public.profiles.role = 'admin'`, checked by `private.is_admin()`.

## Three things worth knowing

**Supabase grants ALL on new public tables by default.** A fresh project ships
with `alter default privileges in schema public grant all on tables to anon,
authenticated`, so every table is born with SELECT/INSERT/UPDATE/DELETE for
both roles, `anon` had DELETE on `profiles`. RLS was blocking it, but that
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

**Role lives in `public.profiles`, never `user_metadata`**, that field is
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
| `admin@ayn.test` | admin | n/a |
| `amara@` `kwame@` `ngozi@` `thandiwe@` | member | approved + consented → in directory |
| `yusuf@` | member | approved, **consent withheld** → hidden |
| `chidi@` | member | pending → in review queue |
| Fatima Bello | no account | pending, applied from the public form |

Plus 2 volunteer applications (1 approved, 1 pending). The spread is
deliberate, it exercises every RLS branch.

**Delete these before launch.** Anyone with the repo has the password.

```sql
delete from auth.users where email like '%@ayn.test';
```

### Promoting a real admin

`profiles.role` defaults to `member`, and `profiles_guard_role` blocks changes
from non-admins, so the first promotion must come from the SQL editor, which
runs as service role:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

## Not wired up yet

`app/src/lib/api.js` exists but no component imports it, forms still submit
nothing. That is Phase 4.
