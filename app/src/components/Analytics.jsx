import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Google Analytics 4 and search-console verification, both switched on by
 * environment variable only.
 *
 * Nothing here contains an AYN account identifier, because none has been
 * issued yet. Set the variables in Vercel (Project → Settings → Environment
 * Variables, Production) and redeploy:
 *
 *   VITE_GA4_ID              G-XXXXXXXXXX   measurement ID from GA4
 *   VITE_BING_VERIFICATION   the content="" value from Bing Webmaster Tools
 *
 * Google Search Console is NOT here: its verification tag is written straight
 * into index.html, so it is in the served HTML of every page before any
 * script runs. Verification that depends on JavaScript is fragile, and two
 * sources for one tag is how you end up with two tags.
 *
 * With none of them set this component renders nothing and loads nothing, so
 * no visitor pays for an analytics script that reports to no one.
 */
const GA_ID = import.meta.env.VITE_GA4_ID;
const BING = import.meta.env.VITE_BING_VERIFICATION;

function upsertMeta(name, content) {
  if (!content) return;
  let tag = document.head.querySelector(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute('name', name);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

export function Analytics() {
  const { pathname, search } = useLocation();
  const loaded = useRef(false);

  // Bing's verification tag, if one has been issued.
  useEffect(() => {
    upsertMeta('msvalidate.01', BING);
  }, []);

  useEffect(() => {
    if (!GA_ID) return;

    if (!loaded.current) {
      loaded.current = true;

      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() {
        window.dataLayer.push(arguments);
      };
      window.gtag('js', new Date());
      // Page views are sent per route change below, so the automatic one
      // would double-count the first page.
      window.gtag('config', GA_ID, { send_page_view: false });

      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
      document.head.appendChild(s);
    }

    // A router navigation changes no document, so GA has to be told.
    window.gtag('event', 'page_view', {
      page_path: pathname + search,
      page_location: window.location.href,
      page_title: document.title,
    });
  }, [pathname, search]);

  return null;
}
