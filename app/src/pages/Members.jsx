import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Inbox,
  Globe,
  Award,
  HandHeart,
} from 'lucide-react';
import {
  getMemberDirectory,
  getMemberCountries,
  resolvePhotoUrls,
} from '../lib/api.js';
import { MemberCard } from '../components/MemberCard.jsx';
import { WhatsAppCta } from '../components/WhatsApp.jsx';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';

/**
 * The public member directory.
 *
 * Every member profile AYN has not turned down or withdrawn, free or paid.
 * It reads list_directory_members(), which projects only the columns the
 * public directory was always allowed to show; email, phone, institution,
 * every payment detail and the account id itself are unreachable from here,
 * whatever this page asks for.
 *
 * Deliberately not clickable: a member has no profile page of their own.
 * Everything the directory is allowed to show is already on the card.
 *
 * Ambassador and Volunteer are designations on a member, not separate kinds
 * of account, so they appear here as badges rather than as a different list.
 * /ambassadors and /volunteers are this same directory filtered; see
 * docs/superpowers/specs/2026-12-21-member-designations-design.md.
 */

const PER_PAGE = 12;

/** The designation filters, in the order someone is likely to want them. */
const DESIGNATIONS = [
  { value: 'ambassador', label: 'Ambassadors', Icon: Globe },
  { value: 'volunteer', label: 'Volunteers', Icon: HandHeart },
  { value: 'mentor', label: 'Mentors', Icon: Award },
];

export default function MembersDirectory() {
  useSeo(pageMeta('/members'));

  const [rows, setRows] = useState([]);
  // photo_path -> displayable URL. member-photos is private, so a stored key
  // has to be signed before it can go in an <img src>.
  const [photos, setPhotos] = useState({});
  const [count, setCount] = useState(0);
  const [countries, setCountries] = useState([]);
  const [filters, setFilters] = useState({ search: '', country: '', designation: null });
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
  const active = filters.search || filters.country || filters.designation;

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
            Everyone with an African Youth Nexus account, from across the continent. A profile
            appears here as soon as somebody joins; badges show who has completed the official
            registration and who holds an Ambassador or Volunteer designation. Emails and phone
            numbers are never published.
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

            {DESIGNATIONS.map(({ value, label, Icon }) => (
              <button
                type="button"
                key={value}
                className={`vol-chip${filters.designation === value ? ' is-on' : ''}`}
                aria-pressed={filters.designation === value}
                onClick={() =>
                  setFilter({ designation: filters.designation === value ? null : value })
                }
              >
                <Icon size={16} /> {label}
              </button>
            ))}

            {active && (
              <button
                type="button"
                className="vol-filters__clear"
                onClick={() => setFilter({ search: '', country: '', designation: null })}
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
                  : 'No member profiles yet. They appear here as soon as someone registers.'}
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
                  <MemberCard key={m.id} row={m} photo={photos[m.photo_path]} />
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
