/**
 * Prerender the public routes to static HTML, then write sitemap.xml.
 *
 * Why this exists
 * ---------------
 * The site is a Vite single-page app: one index.html, one JS bundle, every
 * page assembled in the browser. Google can usually render that, but it costs
 * a second pass and it is not guaranteed; the answer engines matter more —
 * most of them read the HTML they are served and do not execute JavaScript at
 * all. Before this script, every URL returned the same empty shell with the
 * same title, so there was nothing to read and nothing to tell apart.
 *
 * So after the normal client build, the same React tree is rendered once per
 * route in Node and written to disk. Vercel serves dist/join/index.html for
 * /join, the visitor gets HTML they can read before any script runs, and the
 * bundle then hydrates it into the live app. Nothing about the app's
 * architecture changes.
 *
 * This step is load-bearing, so it fails loudly
 * -------------------------------------------------
 * vercel.json no longer rewrites every unmatched path to index.html — that
 * rewrite is what answered mistyped URLs with the home page and a 200. Each
 * route is now a real file instead, which means a build that does not write
 * those files would 404 half the site. So anything unexpected in here exits
 * non-zero: the build fails, Vercel keeps the previous deployment serving,
 * and nobody finds out from a visitor.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, '..');
const dist = path.join(appDir, 'dist');
const ssrEntry = path.join(appDir, 'dist-ssr', 'entry-server.js');

const log = (...args) => console.log('[prerender]', ...args);

/* ------------------------------------------------------------------- env -- */

/**
 * Supabase credentials, from the environment on Vercel and from .env.local
 * when run by hand. Only the anon key is ever used, and only for reads the
 * public already has: `status = 'published'`.
 */
async function loadEnv() {
  const env = {
    url: process.env.VITE_SUPABASE_URL,
    key: process.env.VITE_SUPABASE_ANON_KEY,
  };
  if (env.url && env.key) return env;

  for (const file of ['.env.local', '.env']) {
    const full = path.join(appDir, file);
    if (!existsSync(full)) continue;
    const text = await readFile(full, 'utf8');
    for (const line of text.split('\n')) {
      const match = line.match(/^\s*(VITE_SUPABASE_URL|VITE_SUPABASE_ANON_KEY)\s*=\s*(.*)\s*$/);
      if (!match) continue;
      const value = match[2].trim().replace(/^["']|["']$/g, '');
      if (match[1] === 'VITE_SUPABASE_URL') env.url = env.url || value;
      else env.key = env.key || value;
    }
    if (env.url && env.key) break;
  }
  return env;
}

/** Published posts, newest first. Returns [] rather than failing the build. */
async function fetchPosts(env) {
  if (!env.url || !env.key) {
    log('no Supabase credentials — prerendering static routes only');
    return [];
  }
  const query =
    '/rest/v1/posts?select=id,title,slug,excerpt,body,image_path,category,published_at,updated_at'
    + '&status=eq.published&order=published_at.desc';
  try {
    const res = await fetch(env.url.replace(/\/$/, '') + query, {
      headers: { apikey: env.key, Authorization: `Bearer ${env.key}` },
    });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    const rows = await res.json();
    return Array.isArray(rows) ? rows.filter((p) => p.slug) : [];
  } catch (err) {
    log('could not read posts:', err.message);
    return [];
  }
}

/* -------------------------------------------------------------- rendering -- */

/** Strip the placeholder metadata the template carries, keep everything else. */
function stripTemplateMeta(html) {
  return html
    .replace(/[ \t]*<title data-seo="1">[\s\S]*?<\/title>\r?\n?/g, '')
    .replace(/[ \t]*<meta\b[^>]*\bdata-seo="1"[^>]*>\r?\n?/g, '')
    .replace(/[ \t]*<link\b[^>]*\bdata-seo="1"[^>]*>\r?\n?/g, '');
}

const PRELOAD_SAFE = (value) =>
  JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

function buildPage({ template, head, body, preload }) {
  let html = template.replace('</head>', `  ${head}\n  </head>`);
  html = html.replace('<div id="root"></div>', `<div id="root">${body}</div>`);
  if (preload) {
    html = html.replace(
      '</body>',
      `  <script>window.__AYN_PRELOAD__=${PRELOAD_SAFE(preload)}</script>\n  </body>`
    );
  }
  return html;
}

/** dist/<route>/index.html, or dist/index.html for the root. */
async function writeRoute(route, html) {
  const target =
    route === '/'
      ? path.join(dist, 'index.html')
      : path.join(dist, route.replace(/^\//, ''), 'index.html');
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, html, 'utf8');
}

/* ---------------------------------------------------------------- sitemap -- */

function buildSitemap(entries) {
  const rows = entries
    .map(({ loc, lastmod, changefreq, priority }) =>
      [
        '  <url>',
        `    <loc>${loc}</loc>`,
        lastmod ? `    <lastmod>${lastmod}</lastmod>` : '',
        changefreq ? `    <changefreq>${changefreq}</changefreq>` : '',
        priority ? `    <priority>${priority}</priority>` : '',
        '  </url>',
      ]
        .filter(Boolean)
        .join('\n')
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    rows,
    '</urlset>',
    '',
  ].join('\n');
}

/* ------------------------------------------------------------- route guard -- */

/**
 * Every route in App.jsx must be described in PAGES, or it ships with no
 * prerendered file and 404s in production.
 *
 * Cheap insurance against the way this breaks six months from now: someone
 * adds <Route path="/partners"> and nothing tells them it also needs an entry
 * in lib/seo.js. The build tells them.
 */
async function assertRoutesDeclared(declared) {
  const app = await readFile(path.join(appDir, 'src', 'App.jsx'), 'utf8');
  const found = [...app.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]);

  const dynamic = found.filter((r) => r.includes(':') || r.includes('*'));
  const fixed = found.filter((r) => !r.includes(':') && !r.includes('*'));
  const missing = fixed.filter((r) => !declared.includes(r));

  if (missing.length) {
    throw new Error(
      `these routes are in App.jsx but not in PAGES in src/lib/seo.js, so they would `
      + `have no prerendered file and would 404: ${missing.join(', ')}`
    );
  }

  // Dynamic routes are served by the SPA fallback, which is spelled out in
  // vercel.json one prefix at a time. Worth saying out loud at build time.
  log(`dynamic routes needing a rewrite in vercel.json: ${dynamic.join(', ') || 'none'}`);
}

/* ------------------------------------------------------------------- main -- */

async function main() {
  if (!existsSync(ssrEntry)) {
    throw new Error(
      'no SSR bundle at dist-ssr/entry-server.js — the "vite build --ssr" step did not run'
    );
  }

  const seo = await import('../src/lib/seo.js');
  const { setPreload } = await import('../src/lib/preload.js');
  const { render } = await import(pathToFileURL(ssrEntry).href);

  await assertRoutesDeclared(seo.STATIC_ROUTES);

  const template = stripTemplateMeta(await readFile(path.join(dist, 'index.html'), 'utf8'));
  const env = await loadEnv();
  const posts = await fetchPosts(env);
  log(`${posts.length} published post(s)`);

  const sitemap = [];
  let rendered = 0;

  /* ---- fixed routes ---- */
  for (const route of seo.STATIC_ROUTES) {
    const meta = seo.pageMeta(route);
    const preload =
      route === '/blog'
        ? {
            route,
            data: {
              posts: posts.slice(0, 9).map(({ body, ...rest }) => rest),
              count: posts.length,
              categories: [...new Set(posts.map((p) => p.category).filter(Boolean))].sort(),
            },
          }
        : null;

    /**
     * The account and admin routes get their head tags and an empty body.
     *
     * They are all lazy-loaded (see App.jsx), and renderToString cannot wait
     * for a lazy chunk: it renders the Suspense fallback and leaves a broken
     * boundary in the markup, which React then reports in the console on
     * every visit. They are noindex, so prerendered body text buys nothing —
     * the title and the robots tag are the whole point. Client render, clean
     * console.
     */
    const prerenderBody = meta.robots === undefined;

    setPreload(preload);
    const body = prerenderBody ? render(route) : '';
    setPreload(null);

    await writeRoute(route, buildPage({
      template,
      head: seo.renderHeadTags(meta),
      body,
      preload,
    }));
    rendered += 1;

    if (seo.inSitemap(route)) {
      sitemap.push({
        loc: seo.abs(route),
        changefreq: route === '/' || route === '/blog' ? 'weekly' : 'monthly',
        priority: route === '/' ? '1.0' : '0.8',
      });
    }
  }

  /* ---- one page per published article ---- */
  for (const post of posts) {
    const route = `/blog/${post.slug}`;
    const meta = seo.articleMeta(post);
    const related = posts
      .filter((p) => p.slug !== post.slug)
      .sort((a, b) => Number(b.category === post.category) - Number(a.category === post.category))
      .slice(0, 3)
      .map(({ body, ...rest }) => rest);

    const preload = { route, data: { post, related } };
    setPreload(preload);
    const body = render(route);
    setPreload(null);

    await writeRoute(route, buildPage({
      template,
      head: seo.renderHeadTags(meta),
      body,
      preload,
    }));
    rendered += 1;

    // A stub — headline published, article not written — is noindex, so it
    // does not belong in the sitemap either.
    if (!meta.robots) {
      sitemap.push({
        loc: seo.abs(route),
        lastmod: (post.updated_at || post.published_at || '').slice(0, 10) || undefined,
        changefreq: 'yearly',
        priority: '0.7',
      });
    }
  }

  /* ---- SPA shell for the dynamic routes ----
     /volunteers/:id and /blog/:slug are rewritten here when no prerendered
     file exists — an ambassador profile, or an article published since the
     last deploy. It must NOT be a copy of the home page: that would serve
     <link rel="canonical" href="https://africanyouthnexus.org/"> on every
     profile, telling a crawler that does not run JavaScript that all of them
     are duplicates of the home page. So the shell carries the organisation's
     description, no canonical at all, and lets useSeo fill in the real
     metadata once the route is known. */
  setPreload(null);
  await writeFile(
    path.join(dist, 'app-shell.html'),
    buildPage({
      template,
      head: seo.renderHeadTags({
        title: `${seo.SITE_NAME} (${seo.SITE_SHORT})`,
        description: seo.PAGES['/'].description,
        image: seo.DEFAULT_IMAGE,
        jsonLd: [seo.organizationSchema(), seo.webSiteSchema()],
      }),
      body: '',
    }),
    'utf8'
  );

  /* ---- 404 ----
     Served by Vercel with a real 404 status for any path that is neither a
     prerendered file nor one of the two dynamic prefixes in vercel.json. */
  setPreload(null);
  await writeFile(
    path.join(dist, '404.html'),
    buildPage({
      template,
      head: seo.renderHeadTags(seo.notFoundMeta()),
      body: render('/__not-found__'),
    }),
    'utf8'
  );

  await writeFile(path.join(dist, 'sitemap.xml'), buildSitemap(sitemap), 'utf8');

  log(`${rendered} route(s) prerendered, plus app-shell.html and 404.html`);
  log(`${sitemap.length} indexable URL(s) in sitemap.xml`);
}

main().catch((err) => {
  console.error('[prerender] FAILED:', err?.stack || err);
  console.error(
    '[prerender] Not deploying a half-prerendered build: with the scoped '
    + 'rewrites in vercel.json, the per-route files are what serve /join, '
    + '/blog and the rest.'
  );
  process.exit(1);
});
