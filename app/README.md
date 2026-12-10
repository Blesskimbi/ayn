# African Youth Nexus — frontend

React 18 + Vite single-page app on a Supabase backend, prerendered to static
HTML at build time. Deployed on Vercel from the repository root; see the root
`README.md` for deployment and `SEO.md` for how metadata, routing and the blog
fit together.

## Run

```bash
npm install
cp .env.example .env.local   # then fill in VITE_SUPABASE_ANON_KEY
npm run dev                  # dev server
npm run build                # production build (client + SSR + prerender)
npm run preview              # serve the built output
npm run images               # re-optimise public/img after adding a photo
```

`npm run build` is three steps: the client build, an SSR bundle of the same
React tree, then `scripts/prerender.mjs`, which writes one static HTML file per
route plus `sitemap.xml`, `404.html` and `app-shell.html`. The prerender fails
the build if a route in `App.jsx` has no entry in `PAGES` — those files are what
Vercel serves, so a missing one would 404 in production.

## Layout

```
index.html                 Vite entry + baseline metadata
vite.config.js
scripts/
  prerender.mjs            static HTML per route, sitemap, 404
  optimise-images.mjs      WebP variants + manifest (run by hand)
public/
  img/                     photographs, plus generated -400/-800 WebP variants
  robots.txt  favicon.svg
src/
  main.jsx                 hydrates the prerendered HTML, or renders fresh
  entry-server.jsx         the same tree, for the prerenderer
  App.jsx                  routes
  styles*.css              design system, pages, admin, mobile
  hooks.js                 useReveal, useCountUp, useInterval, useRemote
  data/
    content.js             every string and image path on the public site
    image-variants.json    generated — do not edit by hand
  lib/
    seo.js                 ORG details, page metadata, all structured data
    useSeo.js              applies a meta object to document.head
    api.js   admin.js      Supabase reads and writes
    supabase.js  auth.jsx  client and session
    optimise-image.js      shrinks a picked photo before upload
    richtext.jsx           renders a post body
  components/
    Chrome.jsx             TopBar, Header, Footer, ToTop
    Sections.jsx           the home-page sections, reused by /about and /programmes
    Img.jsx  Breadcrumbs.jsx  Analytics.jsx  WhatsApp.jsx
  pages/
    Home, Organisation (about/programmes/contact), Blog, Volunteers,
    Join, Auth, MyProfile, Admin, NotFound
```

Copy lives in `data/content.js` and organisation details in `lib/seo.js`, so
components stay layout-only — edit text there, not in JSX.

## Design tokens

Brand colours from the AYN logo, in `styles.css`:

| Token | Value | Used for |
|-------|-------|----------|
| `--purple` | `#5B2D8E` | nav, footer, dark bands, headings |
| `--orange` | `#F47920` | buttons, fills, icons |
| `--orange-t` | `#b35309` | the same orange as *text* — the lighter one fails WCAG AA on white |
| `--green` | `#3A8C3F` | badges, stats, icons |
| `--green-t` | `#2f7233` | green as text on the light tint |

Headings are Space Grotesk, body is Plus Jakarta Sans, both from Google Fonts.
Container is 1140px and corners are square (`--radius: 0`).

## Routes

Public and indexed: `/`, `/about`, `/programmes`, `/contact`, `/volunteers`,
`/volunteers/:id`, `/blog`, `/blog/:slug`, `/join`.
Account and admin, all `noindex`: `/signin`, `/signup`, `/auth/callback`,
`/forgot-password`, `/update-password`, `/profile`, `/admin`.

Adding a route means adding it to `PAGES` in `lib/seo.js` as well; a dynamic
one also needs a rewrite in the root `vercel.json`.

## Images

`npm run images` runs sharp over `public/img`, writing `-400/-800/-1600` WebP
variants and a manifest. The `<Img>` component reads the manifest and emits a
`<picture>` with the right `srcset`, `sizes`, `width` and `height`. Photographs
uploaded later through the admin console never touch this script — they are
resized and converted to WebP in the browser before upload
(`lib/optimise-image.js`).

## Behaviour notes

- No animation or carousel library. `prefers-reduced-motion` turns off the hero
  slideshow, the reveals and the count-up.
- The contact form writes to `public.contact_messages` through Supabase.
- The signed-in surface (`Auth`, `MyProfile`, `Admin`) is code-split: it is the
  bulk of the code and no visitor who is not signed in should download it.
