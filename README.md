# African Youth Nexus (AYN)

Website for African Youth Nexus — <https://africanyouthnexus.org>.
React + Vite frontend (`app/`) on a Supabase backend (`supabase/`), prerendered
to static HTML at build time and deployed on Vercel.

```
app/         React + Vite SPA, prerendered  — see app/README.md
supabase/    migrations, RLS policies, storage buckets, seed SQL
vercel.json  build, routing, redirects and cache headers for Vercel
SEO.md       metadata, routing, the blog, robots policy, analytics setup
EMAIL.md     the branded confirmation email, Resend SMTP setup and testing
```

## Local development

```bash
cd app
npm install
cp .env.example .env.local   # then fill in VITE_SUPABASE_ANON_KEY
npm run dev
```

## Deploy to Vercel

The repo root is **not** the app root, so everything Vercel needs is declared in
`vercel.json` — no dashboard build settings to change.

1. **Import the repo** on Vercel. Leave Framework Preset as *Other* and Root
   Directory as the repo root; `vercel.json` supplies the rest:

   | Setting | Value |
   |---|---|
   | Install command | `npm install --prefix app` |
   | Build command | `npm run build --prefix app` |
   | Output directory | `app/dist` |

2. **Add the environment variables** (Project → Settings → Environment
   Variables), for Production, Preview and Development:

   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://florlsabrjgzqfuztewb.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | the project's publishable (anon) key |

   Set both for **Preview** as well as Production, or preview deployments
   build without a database and every data-backed section renders empty.

   Only the **anon/publishable** key belongs here — `VITE_*` vars are compiled
   into the JS bundle and shipped to every visitor. The `service_role` key must
   never be set on this project. Row access is enforced by RLS in the database.

   Vite reads env vars at **build time**, so changing one requires a redeploy,
   not just a restart.

3. **Deploy.** Without the two variables the site still builds and serves; the
   UI reports that Supabase is not configured instead of crashing
   (`app/src/lib/supabase.js`).

### Supabase settings you must update by hand

**This is the fix for confirmation emails pointing at `localhost:3000`.**

The app now asks Supabase to return users to `<current origin>/auth/callback`
(`authRedirectTo()` in `app/src/lib/api.js`). Supabase only honours that if the
URL is on the allow-list — otherwise it silently falls back to **Site URL**,
which is what produced `ERR_CONNECTION_REFUSED` on `localhost:3000`.

In **Authentication → URL Configuration**:

| Field | Set to |
|---|---|
| **Site URL** | `https://<your-project>.vercel.app` — the production URL, nothing else |
| **Redirect URLs** | `https://<your-project>.vercel.app/auth/callback`<br>`https://<your-project>-*.vercel.app/auth/callback` (preview deploys)<br>`http://localhost:5173/auth/callback` (local dev) |

Notes:

- The redirect carries a `?next=` parameter, so entries need to tolerate a
  query string. Supabase matches these as globs — if a link still lands on the
  wrong place, widen the entry to `.../auth/callback**`.
- Changing Site URL affects **new** emails only. A confirmation link already
  sitting in someone's inbox still points at the old host; they need a fresh
  one. The sign-up screen has a "Send again" button, and `/forgot-password`
  issues a recovery link.
- The confirmation email is branded — `supabase/templates/confirmation.html`,
  pasted into **Authentication → Emails → Templates**. It links to
  `{{ .ConfirmationURL }}`, which honours the redirect; keep that variable
  whatever else changes. Sending goes through Resend SMTP. Setup, credentials
  and the test script are in `EMAIL.md`.

Unrelated to the redirect, also check **Authentication → Providers → Email**:
if *Confirm email* is on (the default), sign-up returns no session until the
link is opened — which is what the sign-up screen now says.

Finally, turn on **Authentication → Providers → Email → Leaked password
protection**. It checks new passwords against HaveIBeenPwned and is off by
default; `supabase db advisors --type security` reports it until you do.

## Administration

### Roles

| Role | Can do |
|---|---|
| `super_admin` | Everything, and the only role that may assign roles |
| `admin` | Every section except assigning roles |
| `content_manager` | Events, posts, testimonials, team, ambassadors, moderation |
| `membership_manager` | Member and volunteer applications, photos, messages |

`member`, `volunteer` and `mentor` have no dashboard access.

Two rules are enforced by a trigger on `public.profiles`, not by the UI:
**only a super admin may assign or remove a staff role**, and **nobody may
change their own role**, a super admin included — so a single compromised
session cannot entrench itself.

Every admin RPC re-checks its own predicate in its body, so hiding a tab is
never the control. Hiding tabs is only there to avoid showing someone a
section that would refuse them.

### Promoting the first super admin

Because no session can grant itself a staff role, the first one is set out of
band. In the SQL editor:

```sql
alter table public.profiles disable trigger profiles_guard_role;
update public.profiles set role = 'super_admin' where email = 'you@example.org';
alter table public.profiles enable trigger profiles_guard_role;
```

After that, every role change goes through **Staff & roles** in the dashboard.

### Seeding a development database

`supabase/seed.sql` creates one admin and six members on `@ayn.test` so the
admin console and the RLS branches can be exercised locally.

It no longer contains a password. One must be supplied at run time, and the
script refuses to run at all if the database already holds an account that is
not a fixture:

```bash
psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 \
  -c "set ayn.seed_password = 'pick-something-local'" \
  -f supabase/seed.sql
```

The earlier version of this file did carry a shared password in plain text, in
this public repository, for an account holding the `admin` role. Treat that
password as compromised wherever it was reused. Removing it from the current
revision does not remove it from Git history — see `SECURITY.md`.

### Before going live

Remove the seeded fixtures from any database that is reachable from the
internet. `supabase/migrations/20261210120000_remove_demo_content.sql` does
this, reports what it touched and aborts if anything survives. It deletes the
fixture volunteers, members and accounts, and unpublishes (never deletes) the
three seeded testimonials.

### Why the SPA rewrite matters

`app/src/App.jsx` uses `BrowserRouter`, so `/volunteers` and `/admin` are
client-side routes with no file behind them. The `rewrites` rule in
`vercel.json` serves `index.html` for any path that isn't a real static file —
without it, a page reload or a shared deep link returns 404.
