import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Routers keep scroll position across navigations. Reset on path change, and
 * scroll to the anchor when the home page is reached via "/#section".
 */
export function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      // Wait a frame so the target section has mounted.
      const id = requestAnimationFrame(() => {
        const el = document.querySelector(hash);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return () => cancelAnimationFrame(id);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);

  return null;
}
