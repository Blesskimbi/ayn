import { Link } from 'react-router-dom';
import { Home, Users, BookOpen, Mail } from 'lucide-react';
import { useSeo } from '../lib/useSeo.js';
import { notFoundMeta } from '../lib/seo.js';

/**
 * Honest dead end.
 *
 * Unknown paths used to redirect to "/" with a 200, which tells a search
 * engine the home page lives at a thousand URLs. This page is noindex, and
 * Vercel serves it with a real 404 for any path outside the two dynamic
 * prefixes (see the rewrites in vercel.json).
 */
export default function NotFound() {
  useSeo(notFoundMeta());

  return (
    <section className="section">
      <div className="container">
        <div className="placeholder">
          <h1 className="h2">That page doesn’t exist</h1>
          <p>
            The link may be out of date, or the address mistyped. Here is where most people
            are heading:
          </p>
          <ul className="notfound__links">
            <li>
              <Link to="/">
                <Home size={16} /> Home
              </Link>
            </li>
            <li>
              <Link to="/volunteers">
                <Users size={16} /> Ambassadors &amp; mentors
              </Link>
            </li>
            <li>
              <Link to="/blog">
                <BookOpen size={16} /> Blog
              </Link>
            </li>
            <li>
              <Link to="/join">
                <Mail size={16} /> Become a member
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
