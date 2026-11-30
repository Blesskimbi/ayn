# Dorothy & Cecilia Memorial Foundation

React + Vite frontend (`app/`) on a Supabase backend (`supabase/`).

```
app/         React + Vite SPA  — see app/README.md
supabase/    migrations, RLS policies, storage buckets, seed SQL
vercel.json  build + routing config for Vercel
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
- Supabase's default confirmation-email template links to `{{ .ConfirmationURL }}`,
  which already honours the redirect. Only edit the template under
  **Authentication → Email Templates** if you have customised it.

Unrelated to the redirect, also check **Authentication → Providers → Email**:
if *Confirm email* is on (the default), sign-up returns no session until the
link is opened — which is what the sign-up screen now says.

### Why the SPA rewrite matters

`app/src/App.jsx` uses `BrowserRouter`, so `/volunteers` and `/admin` are
client-side routes with no file behind them. The `rewrites` rule in
`vercel.json` serves `index.html` for any path that isn't a real static file —
without it, a page reload or a shared deep link returns 404.
