# SEO, structured data and answer-engine setup

How search works on africanyouthnexus.org, what to do when you add a page or
publish an article, and the account setup that still needs a human.

Everything here is implemented in the repo. Nothing in it depends on a
dashboard setting that is not also written down below.

---

## 1. How metadata works

The site is a Vite single-page app. A single-page app has one HTML file, so by
default every URL serves the same `<title>`, the same description and no
content at all until JavaScript runs. Google can usually cope; most answer
engines (ChatGPT Search, Perplexity, Bing Copilot) read the HTML they are
served and do not run JavaScript.

So metadata is declared once and rendered twice.

| | |
|---|---|
| `app/src/lib/seo.js` | **The single source of truth.** The verified organisation details (`ORG`), plus titles, descriptions, canonicals, Open Graph, Twitter cards and every JSON-LD node. Dependency-free, so plain Node can import it. `data/content.js` reads its contact fields and social links from `ORG`, so the footer, the contact panel and the Organization schema cannot disagree. |
| `app/src/lib/useSeo.js` | At runtime, applies a meta object from `seo.js` to `document.head`. One `useSeo(...)` call per page component. |
| `app/scripts/prerender.mjs` | At build time, renders the same React tree once per route in Node, injects the same head tags, and writes `dist/<route>/index.html` plus `sitemap.xml`, `404.html` and `app-shell.html`. |

Because the build and the browser both render from `seo.js`, the HTML a
crawler reads and the DOM a visitor ends up with cannot drift apart. Every
generated tag carries `data-seo="1"`, which is how `useSeo` recognises what
the build wrote and replaces it instead of appending a second copy.

### The build

```bash
npm run build --prefix app
```

1. `vite build` — the normal client build.
2. `vite build --ssr src/entry-server.jsx` — the same tree, bundled for Node.
3. `node scripts/prerender.mjs` — one HTML file per route, plus the sitemap.

Step 3 **fails the build** if anything is wrong. That is deliberate: see §2.

---

## 2. Routing: why there is no catch-all rewrite

`vercel.json` used to rewrite `/(.*)` to `/index.html`. That is the standard
single-page-app trick, and it meant:

- `/robots.txt` and `/sitemap.xml` returned the home page as HTML with a 200.
- Every mistyped URL returned the home page with a 200 — a soft 404. Search
  engines read that as "the home page lives at infinitely many addresses".

Now each route is a real file, and only the two genuinely dynamic prefixes
fall back to the app:

```json
"rewrites": [
  { "source": "/volunteers/:id", "destination": "/app-shell.html" },
  { "source": "/blog/:slug",     "destination": "/app-shell.html" }
]
```

Anything else that does not exist gets `404.html` with a real 404 status.

`app-shell.html` is an empty shell with the organisation's description and
**no canonical tag**. It must not be a copy of the home page: that would tell
a crawler that every ambassador profile is a duplicate of `/`.

**Consequence:** a route that exists in `App.jsx` but has no prerendered file
would 404 in production. Two guards prevent that:

- `prerender.mjs` reads `App.jsx`, compares its `<Route path="…">` list with
  `PAGES` in `seo.js`, and fails the build naming any route that is missing.
- The prerender exits non-zero on any error, so a broken build never
  deploys and Vercel keeps the previous deployment serving.

### Adding a page

1. Add the `<Route>` in `app/src/App.jsx`.
2. Add an entry to `PAGES` in `app/src/lib/seo.js` (title, description, image,
   `imageAlt`; `index: false` if it must not be indexed).
3. Call `useSeo(pageMeta('/your-path'))` at the top of the page component.
4. `npm run build --prefix app`. If you skipped step 2 the build says so.

A page that must be *crawlable* also has to be imported eagerly in `App.jsx`.
`renderToString` cannot wait for a `lazy()` chunk, so lazy routes prerender
empty — which is why the account and admin screens are lazy (smaller bundle,
and they are `noindex` anyway) and every public page is not.

---

## 3. The blog

| | |
|---|---|
| `/blog` | Index: category filter, pagination, cards linking to each article. |
| `/blog/:slug` | Article: breadcrumbs, byline, dates, reading time, table of contents, body, related articles, `BlogPosting` schema. |

Articles come from `public.posts`, which already had every column needed
(`slug`, `excerpt`, `body`, `image_path`, `category`, `published_at`,
`updated_at`). **No schema change was needed and none was made.**

### Writing an article

Write it in the admin console (Content → Blog posts). `body` is plain text,
and a small amount of Markdown is understood — enough for structure, which is
what search engines and answer engines actually use:

```
## A question someone would type into Google
Answer it in the first sentence or two.

### A narrower sub-point

- a list item
- another

1. a numbered step
2. the next step

> a pulled-out quote

**bold**, and [a link](https://example.org) to a source.
```

`##` headings become the table of contents and the on-page anchors. Writing
them as the questions a reader would ask is the single most useful thing you
can do for AI Overviews and ChatGPT Search.

### Thin articles are not indexed

A published post whose `body` is under 400 characters is treated as a stub:
`noindex`, no `BlogPosting` schema, kept out of the sitemap, and the page says
plainly that the article is still being written. Three such stubs exist in the
database now (seeded placeholders). They become indexable the moment someone
writes them — no code change.

### New articles and the static build

An article that exists at build time gets its own prerendered HTML file. One
published afterwards is served by `app-shell.html` and rendered in the browser:
it works, it gets correct metadata, but its text is not in the served HTML
until the next deploy. After publishing, redeploy — either push a commit or
use a Vercel **Deploy Hook** (Project → Settings → Git → Deploy Hooks; a POST
to that URL rebuilds).

---

## 4. robots.txt and the AI crawlers

`app/public/robots.txt`. Edit it like any other file; nothing else depends on
it.

- **Search engines** get everything public, and nothing under `/admin`,
  `/profile`, `/signin`, `/signup`, `/auth/`, the password routes, or the
  directory's filter query strings.
- **Answer engines** that cite and link back (`OAI-SearchBot`, `ChatGPT-User`,
  `PerplexityBot`, `Perplexity-User`, `Claude-SearchBot`, `Claude-User`) are
  treated exactly like search engines. They send readers.
- **Model-training crawlers** (`GPTBot`, `ClaudeBot`, `Google-Extended`,
  `Applebot-Extended`, `meta-externalagent`, `CCBot`) may read AYN's own
  pages — being described accurately when someone asks an assistant about
  African youth organisations is worth having — but **not** `/volunteers`.
  Those pages carry named young people's photographs, countries, studies and
  occupations, consented for AYN's own directory, not for a training set.
  **This is a decision AYN should confirm, not a technical default.**
- `Bytespider` is blocked outright: no search or answer product behind it.

A crawler obeys only the most specific group matching its name, which is why
the private-route lines are repeated in every group rather than inherited.

---

## 5. Structured data

One `@graph` per page, so there is a single JSON-LD block to read and debug.

| Type | Where |
|---|---|
| `Organization`, `WebSite` | home page, app shell |
| `WebPage` / `CollectionPage` | every public page |
| `BreadcrumbList` | every page below the root, matching the visible trail |
| `BlogPosting` | articles with a body |
| `Person` | published ambassador profiles |
| `AboutPage` / `ContactPage` | /about and /contact |
| `Event` | injected by the events section for rows that have a real start date |

What is deliberately **absent**, and must stay absent until AYN supplies
verified facts:

- `foundingDate` — not yet supplied by AYN. Leave it unset.
- A street address, city, or regional office. The schema carries
  `addressCountry: "CM"` and nothing else, which is true; a street line would
  have to be invented.
- Any second phone number, and any social account beyond the two official
  ones in `ORG.socials`.
- `AggregateRating`, `Review`, awards — AYN has none; inventing them is
  structured-data spam and a manual-action risk.
- A named article `author`. `posts.author_id` points at `auth.users`, which the
  public cannot read, and no byline is shown on the page, so the author is the
  organisation. Naming a person would be a fabricated credential.
- `NGO` rather than `Organization` as the Organization type, because the site
  itself says AYN is still working towards registration.

Validate against the live URL once deployed:

- <https://search.google.com/test/rich-results>
- <https://validator.schema.org/>

---

## 6. Analytics and search console

Nothing is hardcoded. `app/src/components/Analytics.jsx` reads three
environment variables and renders nothing at all when they are unset, so no
visitor pays for a script that reports to nobody.

| Variable | Where it comes from |
|---|---|
| `VITE_GA4_ID` | GA4 → Admin → Data streams → your web stream → Measurement ID (`G-…`) |
| `VITE_BING_VERIFICATION` | Bing Webmaster Tools → Meta tag option → the `content` value only |

**Google Search Console is already verified** and is not an environment
variable. Its tag is written directly into `app/index.html`:

```html
<meta name="google-site-verification" content="sg6YZUykQwBc5Py-hA16ozriFn0vY2dF6S7VPG_e0VM" />
```

It deliberately carries no `data-seo` attribute — that marker is what the
prerenderer and `useSeo` strip and rewrite per route — so it survives the
build and appears exactly once in the served HTML of every page, before any
JavaScript runs. Do not add a second copy through `Analytics.jsx`.

Set them in Vercel → Project `ayn` → Settings → Environment Variables
(Production), then redeploy. Page views are sent per route change, because a
router navigation does not load a document and GA would otherwise count one
page view per session.

### Verifying the domain

Google: done, by the tag above. Click **Verify** in Search Console once the
site is deployed.

Bing Webmaster Tools can import the property straight from Search Console,
which is the quickest route. Otherwise set `VITE_BING_VERIFICATION`.

If you ever want a property that covers every subdomain at once, add a
**Domain** property instead and verify by DNS — the domain is on Vercel DNS,
so that is `npx vercel dns add africanyouthnexus.org "@" TXT "google-site-verification=…"`.

### Then

1. Submit `https://africanyouthnexus.org/sitemap.xml` in Search Console →
   Sitemaps, and in Bing Webmaster Tools.
2. URL Inspection on `/` → **Test live URL** → *View tested page* and confirm
   the rendered HTML contains the body copy. It should, because the page is
   prerendered.
3. Watch, in order of usefulness: Page indexing (what got indexed and what
   did not), Performance (queries, impressions, clicks, average position),
   Core Web Vitals, and GA4 → Acquisition → Traffic acquisition → Organic
   Search.
4. A URL appearing in the sitemap is a request, not a result. Indexing takes
   days to weeks for a new domain and is never guaranteed.

---

## 7. Images

`npm run images --prefix app` runs sharp over `public/img`, writing
`-400/-800/-1600` WebP variants beside every photograph, capping the JPEG
fallback at 1600px, and recording sizes in `src/data/image-variants.json`.
Run it after adding or replacing a file, and commit the results — it is
deliberately not part of `npm run build`, so deploys stay fast and the bytes
that were reviewed are the bytes that ship.

`<Img>` reads that manifest and emits a `<picture>` with `srcset`, `sizes`,
`width` and `height`. Anything not in the manifest — a photograph uploaded
through the admin console, which lives in Supabase storage — falls back to a
plain `<img>`; those are resized and converted to WebP **in the browser**
before upload (`src/lib/optimise-image.js`), so no administrator has to know
to shrink a photo first.

Full-bleed CSS backgrounds (hero, cohort band) cannot use `<picture>`, so they
call `variantAtLeast()` with a width measured once on mount, starting from the
phone value on both sides of hydration.

Measured on the home page, with a phone viewport, scrolled to the bottom:
**2,087 KB of images before, 786 KB after**.

## 8. Performance notes

- **Hero.** Six slides were loading ~1.2 MB of background images before the
  hero had painted. Now only the current slide and the next one carry a
  background, both as WebP, and `index.html` preloads the first with
  `imagesrcset` so the phone fetches the 800px copy and a desktop the 1080px
  one.
- **Fonts.** Two `poppins-*.woff2` preloads were removed: no `@font-face` or
  `font-family` in the CSS has referenced Poppins since the redesign to Space
  Grotesk and Plus Jakarta Sans. The files in `app/public/fonts/` are now
  unreferenced and can be deleted.
- **Bundle.** The account and admin screens are `lazy()`, moving ~46 kB raw
  out of the initial download. The remaining ~375 kB raw / ~110 kB gzipped is
  React, `@supabase/supabase-js` and the icon set, all needed on first paint.
- **Layout stability.** Every content image now has either an `aspect-ratio`
  in CSS or a fixed ratio on its wrapper, including the new article hero.
- **Caching.** Hashed assets and fonts are immutable for a year; `/img/*` is a
  day with a week of stale-while-revalidate; `robots.txt` and `sitemap.xml`
  are an hour so corrections propagate quickly.

- **Accessibility.** Every public page scores 100 in Lighthouse. Two brand
  colours needed text-grade variants to pass WCAG AA — `--orange-t` (#b35309)
  and `--green-t` (#2f7233). The original `--orange` is 2.76:1 on white, so it
  now covers fills, icons and decoration only; anything that carries text, a
  button and the contact panel included, uses the deeper one.
