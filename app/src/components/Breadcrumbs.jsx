import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

/**
 * Visible breadcrumb trail.
 *
 * `items` is [{ name, path }] from the site root inwards; the last entry is
 * the current page and renders as text, not a link. The same array is handed
 * to breadcrumbSchema() so the markup and the structured data cannot
 * disagree — Google checks that they match.
 */
export function Breadcrumbs({ items }) {
  if (!items?.length) return null;

  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <ol>
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={item.path}>
              {last ? (
                <span aria-current="page">{item.name}</span>
              ) : (
                <>
                  <Link to={item.path}>{item.name}</Link>
                  <ChevronRight size={14} aria-hidden="true" />
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
