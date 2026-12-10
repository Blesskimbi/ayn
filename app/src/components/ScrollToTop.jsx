import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Routers keep scroll position across navigations. Reset on path change, and
 * scroll to the anchor when the home page is reached via "/#section".
 */
export function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    // Supabase puts its auth payload in the fragment — "#access_token=…" on a
    // successful email link, "#error=access_denied&error_description=…" on a
    // dead one. Neither is a CSS selector, and querySelector throws a
    // SyntaxError on them, which fired an uncaught error on every single
    // confirmation and password-reset landing. Only treat a fragment as an
    // anchor when it could actually be an element id.
    const isAnchor = /^#[A-Za-z][\w-]*$/.test(hash);

    if (isAnchor) {
      // Wait a frame so the target section has mounted.
      const id = requestAnimationFrame(() => {
        const el = document.querySelector(hash);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return () => cancelAnimationFrame(id);
    }

    // A fragment that is not an anchor (an auth payload) must not scroll the
    // page either — the callback screen is already at the top.
    if (hash) return undefined;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);

  return null;
}
