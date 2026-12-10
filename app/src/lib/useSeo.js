import { useEffect } from 'react';
import { renderHeadTags, graph } from './seo.js';

/**
 * Apply a meta object from lib/seo.js to document.head.
 *
 * Exactly one call per route. The prerenderer has already written the same
 * tags into the static HTML, each marked `data-seo="1"`, so this clears that
 * set and writes a fresh one rather than appending a second title, a second
 * canonical and a second JSON-LD block.
 *
 * The tags are built from the same `renderHeadTags` the build uses, so a
 * crawler reading the static HTML and a browser that has hydrated see
 * identical metadata.
 */
export function useSeo(meta) {
  // The meta object is rebuilt on every render (it is derived from props and
  // fetched rows), so compare by value, not identity.
  const key = meta ? JSON.stringify(meta) : '';

  useEffect(() => {
    if (!meta) return;

    const head = document.head;
    head.querySelectorAll('[data-seo="1"]').forEach((node) => node.remove());

    const template = document.createElement('template');
    template.innerHTML = renderHeadTags(meta);

    // A <script> that arrives through innerHTML is inert, which is exactly
    // right for ld+json: it is read from the DOM, never executed.
    head.append(template.content);
    document.title = meta.title;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/**
 * Extra structured data owned by a section rather than a page — events load
 * from the database after the page's own metadata is already in place.
 *
 * Marked `data-seo-ld` rather than `data-seo` so `useSeo` leaves it alone
 * when it rewrites the page tags; this hook cleans up after itself.
 */
export function useJsonLd(id, nodes) {
  const payload = nodes && nodes.length ? JSON.stringify(graph(nodes)) : '';

  useEffect(() => {
    if (!payload) return undefined;

    const selector = '[data-seo-ld="' + id + '"]';
    document.head.querySelectorAll(selector).forEach((node) => node.remove());

    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-seo-ld', id);
    script.textContent = payload;
    document.head.appendChild(script);

    return () => script.remove();
  }, [id, payload]);
}
