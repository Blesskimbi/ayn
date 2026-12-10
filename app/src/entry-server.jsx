import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import App from './App.jsx';

/**
 * Build-time entry. `scripts/prerender.mjs` calls this once per route and
 * writes the result into the built index.html.
 *
 * No CSS is imported here on purpose: the client build already emits the
 * stylesheet and links it from index.html, and importing it again would make
 * the SSR bundle carry a copy it cannot use.
 *
 * Nothing fetches during this render. The database-backed sections (team,
 * testimonials, events, posts) load in effects, which do not run on the
 * server, so they prerender in their loading state and fill in on hydration.
 * Everything that matters for search — who AYN is, what it does, its mission,
 * values, pillars, programmes and contact details — comes from
 * src/data/content.js and is therefore in the HTML.
 */
export function render(url) {
  return renderToString(
    <StrictMode>
      <StaticRouter location={url}>
        <App />
      </StaticRouter>
    </StrictMode>
  );
}
