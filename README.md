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

### Supabase settings to update after the first deploy

Add the Vercel URL in the Supabase dashboard, or sign-in redirects will fail:

- **Authentication → URL Configuration → Site URL**: the production URL
- **Redirect URLs**: the production URL plus `https://*-<your-team>.vercel.app/**`
  to cover preview deployments

### Why the SPA rewrite matters

`app/src/App.jsx` uses `BrowserRouter`, so `/volunteers` and `/admin` are
client-side routes with no file behind them. The `rewrites` rule in
`vercel.json` serves `index.html` for any path that isn't a real static file —
without it, a page reload or a shared deep link returns 404.
