import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Search,
  MapPin,
  GraduationCap,
  Briefcase,
  Award,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Users,
  Inbox,
} from 'lucide-react';
import {
  getVolunteers,
  getVolunteerCountries,
  getVolunteer,
  resolvePhotoUrls,
} from '../lib/api.js';
import { WhatsAppCta } from '../components/WhatsApp.jsx';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta, volunteerMeta, notFoundMeta } from '../lib/seo.js';

const PER_PAGE = 12;

/** Monogram stand-in when a volunteer has not uploaded a photo. */
function Avatar({ name, photo, size = 'md' }) {
  // A stored photo_path can outlive the file it points at, a portrait
  // deleted from the repo, or a storage object removed. Fall back to the
  // monogram rather than leaving a broken-image icon on someone's profile.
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
        className={`vol__photo vol__photo--${size}`}
        src={photo}
        alt={name ? `${name}, AYN ambassador` : ''}
        loading={size === 'lg' ? 'eager' : 'lazy'}
        decoding="async"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <div className={`vol__photo vol__photo--${size} vol__photo--fallback`} aria-hidden="true">
      <span>{initials}</span>
    </div>
  );
}

/* ------------------------------------------------------------- directory -- */
export function VolunteersDirectory() {
  useSeo(pageMeta('/volunteers'));

  const [rows, setRows] = useState([]);
  // photo_path -> displayable URL. member-photos is private, so a stored key
  // has to be signed before it can go in an <img src>.
  const [photos, setPhotos] = useState({});
  const [count, setCount] = useState(0);
  const [countries, setCountries] = useState([]);
  const [filters, setFilters] = useState({ search: '', country: '', mentorsOnly: false });
  const [page, setPage] = useState(0);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    getVolunteerCountries().then(({ data }) => setCountries(data ?? []));
  }, []);

  // Debounced so typing in the search box doesn't fire a request per keystroke.
  useEffect(() => {
    setState('loading');
    const id = setTimeout(async () => {
      const { data, count: total, error: err } = await getVolunteers({ ...filters, page, perPage: PER_PAGE });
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
  const active = filters.search || filters.country || filters.mentorsOnly;

  return (
    <>
      <section className="page-head">
        <div className="container">
          <Breadcrumbs
            items={[
              { name: 'Home', path: '/' },
              { name: 'Volunteers', path: '/volunteers' },
            ]}
          />
          <p className="eyebrow">Our Community</p>
          <h1 className="h2">Our Volunteers</h1>
          <p>
            Members who give their time to AYN: facilitating cohorts, mentoring members, and
            keeping the community running across the continent. Volunteering is a designation on
            an existing member profile, and a profile appears here once an administrator approves
            it. Mentors are volunteers who also mentor members one to one.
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
                placeholder="Search by name, field, school or job"
                value={filters.search}
                onChange={(e) => setFilter({ search: e.target.value })}
                aria-label="Search volunteers"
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

            <button
              type="button"
              className={`vol-chip${filters.mentorsOnly ? ' is-on' : ''}`}
              aria-pressed={filters.mentorsOnly}
              onClick={() => setFilter({ mentorsOnly: !filters.mentorsOnly })}
            >
              <Award size={16} /> Mentors only
            </button>

            {active && (
              <button
                type="button"
                className="vol-filters__clear"
                onClick={() => setFilter({ search: '', country: '', mentorsOnly: false })}
              >
                Clear
              </button>
            )}
          </div>

          <p className="vol-count">
            {state === 'loading' ? 'Searching…' : `${count} ${count === 1 ? 'profile' : 'profiles'}`}
          </p>

          {state === 'error' && <p className="auth-card__error">{error}</p>}

          {state === 'ready' && rows.length === 0 && (
            <div className="placeholder">
              <Inbox size={30} strokeWidth={1.5} />
              <p>
                {active
                  ? 'No volunteers match those filters yet.'
                  : 'No volunteer profiles have been published yet.'}
              </p>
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
              <h2 className="sr-only">Published volunteer and mentor profiles</h2>
              <div className="vol-grid">
              {rows.map((v) => (
                <Link className="vol-card" key={v.id} to={`/volunteers/${v.id}`}>
                  <Avatar name={v.full_name} photo={photos[v.photo_path]} />
                  <div className="vol-card__body">
                    {v.is_mentor && (
                      <span className="vol-badge">
                        <Award size={13} /> Mentor
                      </span>
                    )}
                    <h3>{v.full_name}</h3>
                    {v.country && (
                      <p className="vol-card__meta">
                        <MapPin size={14} /> {v.country}
                      </p>
                    )}
                    {(v.field_of_study || v.occupation) && (
                      <p className="vol-card__meta">
                        {v.field_of_study ? <GraduationCap size={14} /> : <Briefcase size={14} />}
                        {v.field_of_study || v.occupation}
                      </p>
                    )}
                    {v.bio && <p className="vol-card__bio">{v.bio}</p>}
                    <span className="vol-card__link">
                      View profile <ArrowRight size={15} />
                    </span>
                  </div>
                </Link>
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

/* ---------------------------------------------------------- profile page -- */
export function VolunteerProfile() {
  const { id } = useParams();
  const [v, setV] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [state, setState] = useState('loading');

  useEffect(() => {
    getVolunteer(id).then(async ({ data, error }) => {
      if (error || !data) {
        setState('missing');
        return;
      }
      setV(data);
      setState('ready');
      // Same reason as the directory: a private storage key needs signing.
      const map = await resolvePhotoUrls([data.photo_path]);
      setPhoto(map[data.photo_path] ?? null);
    });
  }, [id]);

  const links = useMemo(() => Object.entries(v?.links ?? {}), [v]);

  // A profile that is not published must not advertise itself to search
  // engines, so the missing state carries the noindex meta.
  useSeo(v ? volunteerMeta(v) : notFoundMeta());

  if (state === 'loading') {
    return (
      <section className="section">
        <div className="container vol-loading">
          <Loader2 size={26} className="spin" />
        </div>
      </section>
    );
  }

  if (state === 'missing') {
    return (
      <section className="section">
        <div className="container">
          <div className="placeholder">
            <Users size={30} strokeWidth={1.5} />
            <p>That profile isn’t published, or doesn’t exist.</p>
            <Link className="btn btn--navy" to="/volunteers">
              <ArrowLeft size={18} /> Back to ambassadors
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="section">
        <div className="container">
          <Breadcrumbs
            items={[
              { name: 'Home', path: '/' },
              { name: 'Ambassadors & Mentors', path: '/volunteers' },
              { name: v.full_name, path: `/volunteers/${v.id}` },
            ]}
          />

          <Link className="vol-back" to="/volunteers">
            <ArrowLeft size={16} /> All ambassadors
          </Link>

          <div className="vol-profile">
            <aside className="vol-profile__side">
              <Avatar name={v.full_name} photo={photo} size="lg" />
              {v.is_mentor && (
                <span className="vol-badge">
                  <Award size={13} /> Mentor
                </span>
              )}
              <ul className="vol-profile__facts">
                {v.country && (
                  <li>
                    <MapPin size={16} /> <span>{v.country}</span>
                  </li>
                )}
                {v.institution && (
                  <li>
                    <GraduationCap size={16} /> <span>{v.institution}</span>
                  </li>
                )}
                {v.occupation && (
                  <li>
                    <Briefcase size={16} /> <span>{v.occupation}</span>
                  </li>
                )}
              </ul>
              {links.length > 0 && (
                <div className="vol-profile__links">
                  {links.map(([k, url]) => (
                    <a key={k} href={url} target="_blank" rel="noreferrer noopener">
                      {k}
                    </a>
                  ))}
                </div>
              )}
            </aside>

            <div className="vol-profile__main">
              <h1 className="h2">{v.full_name}</h1>
              {v.field_of_study && <p className="vol-profile__study">{v.field_of_study}</p>}
              {v.bio && <p className="vol-profile__bio">{v.bio}</p>}

              {v.skills?.length > 0 && (
                <>
                  <h3 className="vol-profile__h">Skills</h3>
                  <ul className="tag-row">
                    {v.skills.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </>
              )}

              {v.interests?.length > 0 && (
                <>
                  <h3 className="vol-profile__h">Interests</h3>
                  <ul className="tag-row">
                    {v.interests.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <WhatsAppCta />
    </>
  );
}
