import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { getMemberDirectory, resolvePhotoUrls } from '../lib/api.js';
import { MemberCard } from './MemberCard.jsx';

/**
 * Members holding the Ambassador designation.
 *
 * The account-based half of /ambassadors. The other half is the curated list
 * of representatives who have no account, which <CountryAmbassadors /> in
 * Sections.jsx renders above this.
 *
 * Renders nothing at all when no member holds the designation, which is the
 * state AYN starts in: an empty band under a populated curated list would
 * read as a fault rather than as "nobody yet".
 *
 * Deliberately unpaged. The ambassador roster is one per country, so a page
 * control would be furniture for a list that will not need it; if it ever
 * does, this becomes a filtered view of /members.
 */
const MAX = 48;

export function DesignatedAmbassadors() {
  const [rows, setRows] = useState([]);
  const [photos, setPhotos] = useState({});
  const [state, setState] = useState('loading');

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error } = await getMemberDirectory({
        designation: 'ambassador',
        perPage: MAX,
      });
      if (!active) return;
      if (error) {
        // Silent: the curated roster above is the published source of truth,
        // and an error panel under it would say nothing a visitor can act on.
        setState('error');
        return;
      }
      const list = data ?? [];
      setRows(list);
      setState('ready');
      const map = await resolvePhotoUrls(list.map((r) => r.photo_path));
      if (active) setPhotos(map);
    })();
    return () => {
      active = false;
    };
  }, []);

  if (state === 'error' || (state === 'ready' && rows.length === 0)) return null;

  return (
    <section className="section" id="designated-ambassadors">
      <div className="container">
        <div className="center">
          <p className="eyebrow">From Our Members</p>
          <h2 className="h2">Ambassadors in the Community</h2>
          <p style={{ marginBottom: 0 }}>
            Members AYN has given the Ambassador designation. They keep their member profile, and
            some of them volunteer with us too.
          </p>
        </div>

        {state === 'loading' ? (
          <div className="vol-loading" role="status" aria-live="polite">
            <Loader2 size={26} className="spin" />
            <span className="sr-only">Loading…</span>
          </div>
        ) : (
          <div className="vol-grid" style={{ marginTop: '2.5rem' }}>
            {rows.map((row) => (
              <MemberCard key={row.id} row={row} photo={photos[row.photo_path]} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
