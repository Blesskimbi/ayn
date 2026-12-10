/**
 * Build-time data handed to a prerendered page.
 *
 * The blog reads from Supabase in an effect, and effects do not run during
 * prerendering, so without this the static HTML for an article would contain
 * a spinner — exactly the content a crawler that does not execute JavaScript
 * would see. scripts/prerender.mjs fetches the published posts once, puts
 * them here before calling render(), and writes the same JSON into the page
 * as window.__AYN_PRELOAD__ so hydration starts from identical state.
 *
 * It is a cache, never a source of truth: the page still fetches on mount, so
 * an article edited after the last deploy corrects itself on load.
 */

const KEY = '__AYN_PRELOAD__';

/** Called by the prerenderer (Node) before each render. */
export function setPreload(value) {
  globalThis[KEY] = value;
}

/**
 * Read preloaded data, but only if it belongs to the route being rendered —
 * a client-side navigation to another article must not reuse the first one.
 */
export function getPreload(route) {
  const bag = typeof window !== 'undefined' ? window[KEY] : globalThis[KEY];
  if (!bag || bag.route !== route) return null;
  return bag.data ?? null;
}
