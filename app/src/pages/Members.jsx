import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  MapPin,
  GraduationCap,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Inbox,
} from 'lucide-react';
import {
  getMemberDirectory,
  getMemberCountries,
  resolvePhotoUrls,
} from '../lib/api.js';
import { WhatsAppCta } from '../components/WhatsApp.jsx';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';

/**
 * The public member directory.
 *
 * Registered members who ticked the directory box on /join, and nobody else.
 * public.member_directory is a view over public.members that exposes only the
 * consented columns, so this page cannot leak an email, a phone number or
 * anything about a member who did not opt in, whatever it asks for.
 *
 * Deliberately not clickable: unlike an ambassador, a member has no profile
 * page. Everything the directory is allowed to show is already on the card.
 *
 * The ambassadors have their own page, /volunteers. The two are different
 * groups and are kept apart in the navigation as well: members under About
 * Us, ambassadors under Get Involved.
 */

const PER_PAGE = 12;

/** Monogram stand-in when a member has not uploaded a photo. */
function Avatar({ name, photo }) {
  // A stored photo_path can outlive the file it points at. Fall back to the
  // monogram rather than leaving a broken-image icon on someone's card.
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [photo]);

  const initials = (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  if (photo && !broken) {
    return (
      <img
        className="vol__photo vol__photo--md"
        src={photo}
        alt={name ? `${name}, AYN member` : ''}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <div className="vol__photo vol__photo--md vol__photo--fallback" aria-hidden="true">
      <span>{initials}</span>
    </div>
  );
}

export default function MembersDirectory() {
  useSeo(pageMeta('/members'));

  const [rows, setRows] = useState([]);
  // photo_path -> displayable URL. member-photos is private, so a stored key
  // has to be signed before it can go in an <img src>.
  const [photos, setPhotos] = useState({});
  const [count, setCount] = useState(0);
  const [countries, setCountries] = useState([]);
  const [filters, setFilters] = useState({ search: '', country: '' });
  const [page, setPage] = useState(0);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    getMemberCountries().then(({ data }) => setCountries(data ?? []));
  }, []);

  // Debounced so typing in the search box doesn't fire a request per keystroke.
  useEffect(() => {
    setState('loading');
    const id = setTimeout(async () => {
      const { data, count: total, error: err } = await getMemberDirectory({
        ...filters,
        page,
        perPage: PER_PAGE,
      });
      if (err) {
        setError(err);
        setState('error');
        return;
      }
      const list = data ?? [];
      setRows(list);
      setCount(total ?? 0);
      setState('ready');
      setPhotos(await resolvePhotoUrls(list.map((r) => r.photo_path)));
    }, 250);
    return () => clearTimeout(id);
  }, [filters, page]);

  const setFilter = (patch) => {
    setPage(0);
    setFilters((f) => ({ ...f, ...patch }));
  };

  const pages = Math.max(1, Math.ceil(count / PER_PAGE));
  const active = filters.search || filters.country;

  return (
    <>
      <section className="page-head">
        <div className="container">
          <Breadcrumbs
            items={[
              { name: 'Home', path: '/' },
              { name: 'About Us', path: '/about' },
              { name: 'Members', path: '/members' },
            ]}
          />
          <p className="eyebrow">Our Community</p>
          <h1 className="h2">Our Members</h1>
          <p>
            Registered members of African Youth Nexus, from across the continent. A member appears
            here only if they chose to be listed; emails and phone numbers are never published.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="vol-filters">
            <div className="vol-filters__search">
              <Search size={18} />
              <input
                type="search"
                placeholder="Search by name or field of study"
                value={filters.search}
                onChange={(e) => setFilter({ search: e.target.value })}
                aria-label="Search members"
              />
            </div>

            <select
              value={filters.country}
              onChange={(e) => setFilter({ country: e.target.value })}
              aria-label="Filter by country"
            >
              <option value="">All countries</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {active && (
              <button
                type="button"
                className="vol-filters__clear"
                onClick={() => setFilter({ search: '', country: '' })}
              >
                Clear
              </button>
            )}
          </div>

          <p className="vol-count">
            {state === 'loading' ? 'Searching…' : `${count} ${count === 1 ? 'member' : 'members'}`}
          </p>

          {state === 'error' && <p className="auth-card__error">{error}</p>}

          {state === 'ready' && rows.length === 0 && (
            <div className="placeholder">
              <Inbox size={30} strokeWidth={1.5} />
              <p>
                {active
                  ? 'No members match those filters yet.'
                  : 'No members have chosen to appear in the directory yet.'}
              </p>
              {!active && (
                <Link className="btn btn--crimson" to="/join">
                  Become a registered member <ArrowRight size={16} />
                </Link>
              )}
            </div>
          )}

          {state === 'loading' && (
            <div className="vol-loading">
              <Loader2 size={26} className="spin" />
            </div>
          )}

          {state === 'ready' && rows.length > 0 && (
            <>
              {/* Card names are h3; without this the outline jumps h1 -> h3. */}
              <h2 className="sr-only">Listed members</h2>
              <div className="vol-grid">
                {rows.map((m) => (
                  <article className="vol-card vol-card--static" key={m.id}>
                    <Avatar name={m.full_name} photo={photos[m.photo_path]} />
                    <div className="vol-card__body">
                      <h3>{m.full_name}</h3>
                      {m.country && (
                        <p className="vol-card__meta">
                          <MapPin size={14} /> {m.country}
                        </p>
                      )}
                      {m.field_of_study && (
                        <p className="vol-card__meta">
                          <GraduationCap size={14} /> {m.field_of_study}
                        </p>
                      )}
                      {m.bio && <p className="vol-card__bio">{m.bio}</p>}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {pages > 1 && (
            <div className="carousel__nav">
              <button
                className="carousel__btn"
                aria-label="Previous page"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                <ArrowLeft size={20} />
              </button>
              <span className="vol-page">
                {page + 1} / {pages}
              </span>
              <button
                className="carousel__btn"
                aria-label="Next page"
                disabled={page + 1 >= pages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ArrowRight size={20} />
              </button>
            </div>
          )}
        </div>
      </section>

      <WhatsAppCta />
    </>
  );
}
