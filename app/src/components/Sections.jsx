import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Play,
  BookOpen,
  Briefcase,
  MessagesSquare,
  Target,
  Eye,
  GraduationCap,
  TrendingUp,
  Check,
  Users,
  HandHeart,
  MessageCircle,
  Star,
  Quote,
  ChevronLeft,
  ChevronRight,
  Mail,
  MapPin,
  Phone,
  Loader2,
  CalendarDays,
  Newspaper,
  UsersRound,
} from 'lucide-react';
import {
  hero,
  pillars,
  about,
  mission,
  coreValues,
  whatWeDo,
  strategicPillars,
  nexus,
  focusAreas,
  programmes,
  team,
  ambassadors,
  countryAmbassadors,
  cohort,
  testimonials,
  generalCommunity,
  membership,
  volunteer,
  events,
  blog,
  contact,
  site,
} from '../data/content.js';
import { useReveal, useInterval, useRemote } from '../hooks.js';
import { Img, variantAtLeast } from './Img.jsx';
import { sortBoard, isCountryAmbassador } from '../lib/board-order.js';
import { useJsonLd } from '../lib/useSeo.js';
import { eventSchema } from '../lib/seo.js';
import {
  getLeadership,
  getTestimonials,
  getEvents,
  getPosts,
  submitContact,
  publicMediaUrl,
} from '../lib/api.js';

/** Icon names used in content.js → real lucide components. */
const icons = {
  BookOpen,
  Briefcase,
  MessagesSquare,
  Target,
  Eye,
  GraduationCap,
  TrendingUp,
};

/**
 * Width to request for a full-bleed CSS background.
 *
 * Starts at the phone value on both sides of hydration so the markup matches,
 * then measures once on mount. A background holds no layout, so swapping the
 * URL afterwards cannot shift the page.
 */
function useBackgroundWidth() {
  const [width, setWidth] = useState(800);

  useEffect(() => {
    const measure = () => setWidth(window.innerWidth > 900 ? 1600 : 800);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  return width;
}

/* ------------------------------------------------------------------- Hero */
export function Hero() {
  const active = useInterval(hero.slides.length, 4000);

  /**
   * Six slides, six background images, all of them were being requested
   * before the hero had painted, roughly 1.2 MB competing with the one image
   * the visitor can actually see. Only the current slide and the next one
   * carry a background-image; the rest attach as the carousel reaches them.
   *
   * The first render asks for slides 0 and 1 on the server and in the
   * browser alike, so the prerendered HTML and the hydrated DOM agree, and
   * index.html preloads slide 0 for LCP.
   */
  const [loaded, setLoaded] = useState(() => new Set([0, 1 % hero.slides.length]));

  const slideWidth = useBackgroundWidth();

  useEffect(() => {
    const next = (active + 1) % hero.slides.length;
    setLoaded((prev) => {
      if (prev.has(active) && prev.has(next)) return prev;
      const grown = new Set(prev);
      grown.add(active);
      grown.add(next);
      return grown;
    });
  }, [active]);

  return (
    <section className="hero" id="home">
      <div className="hero__slides">
        {hero.slides.map((src, i) => (
          <div
            key={src}
            className={`hero__slide${i === active ? ' is-active' : ''}`}
            style={
              loaded.has(i)
                ? { backgroundImage: `url('${variantAtLeast(src, slideWidth)}')` }
                : undefined
            }
          />
        ))}
      </div>

      <div className="container hero__inner">
        <p className="eyebrow">{hero.eyebrow}</p>
        <h1 className="hero__title">{hero.title}</h1>
        <div className="hero__body">
          {hero.body.split('\n\n').map((para) => (
            <p key={para.slice(0, 32)}>{para}</p>
          ))}
        </div>
        <div className="hero__actions">
          <a className="btn btn--crimson" href={hero.primaryCta.href}>
            {hero.primaryCta.label} <ArrowRight size={18} />
          </a>
          <a className="btn btn--outline" href={hero.secondaryCta.href}>
            <Play size={16} fill="currentColor" /> {hero.secondaryCta.label}
          </a>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- Pillars */
export function Pillars() {
  const ref = useReveal();

  return (
    <section className="focus" aria-labelledby="pillars-heading">
      <div className="container">
        {/* The panel is deliberately untitled in the design, but the cards
            below are h3 and the page would jump from h1 straight to h3. */}
        <h2 className="sr-only" id="pillars-heading">
          What African Youth Nexus focuses on
        </h2>
        <div className="focus__panel reveal" ref={ref}>
          {pillars.map((p) => {
            const Icon = icons[p.icon];
            return (
              <article className="focus__item" key={p.title}>
                <div className="focus__head">
                  <Icon className="focus__icon" size={40} strokeWidth={1.5} />
                  <h3>{p.title}</h3>
                </div>
                <p>{p.body}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ About */
export function About() {
  const ref = useReveal();

  return (
    <section className="section" id="about">
      <div className="container about__grid">
        <div className="about__media reveal" ref={ref}>
          <Img
            className="about__tall"
            src={about.photoTall}
            alt={about.photoTallAlt}
            sizes="(max-width: 900px) 92vw, 36vw"
          />

          {/* Written out rather than counted up: a count-up starts at zero,
              and zero is what the prerendered HTML showed to crawlers and
              link previews. See about.stat in data/content.js. */}
          <div className="about__stat">
            <Users size={40} strokeWidth={1.5} />
            <span>
              <b className="about__stat-num">
                {about.stat.value}
                {about.stat.suffix}
              </b>
              <span className="about__stat-label">{about.stat.label}</span>
            </span>
          </div>

          <Img
            className="about__wide"
            src={about.photoWide}
            alt={about.photoWideAlt}
            sizes="(max-width: 900px) 92vw, 36vw"
          />

          <div className="about__caption">
            <p className="about__caption-title">{about.caption.title}</p>
            <p>{about.caption.body}</p>
          </div>
        </div>

        <div className="about__body">
          <p className="eyebrow">{about.eyebrow}</p>
          <h2 className="h2">{about.title}</h2>
          <p className="about__tagline">{about.tagline}</p>
          <h3 className="about__sub">{about.heading}</h3>
          {about.body.split('\n\n').map((para) => (
            <p key={para.slice(0, 32)}>{para}</p>
          ))}
          <a className="btn btn--navy" href={about.cta.href}>
            {about.cta.label} <ArrowRight size={18} />
          </a>
        </div>
      </div>

      <div className="container">
        <div className="approach">
          <h3 className="approach__title">{about.approach.heading}</h3>
          <div className="approach__body">
            {about.approach.body.split('\n\n').map((para) => (
              <p key={para.slice(0, 32)}>{para}</p>
            ))}

            {/* Learn, Develop, Connect, Act. An ordered list because AYN
                states them as a sequence, not as four separate offers. */}
            <ol className="approach__steps">
              {about.approach.steps.map((step) => (
                <li key={step.label}>
                  <h4>{step.label}</h4>
                  <p>{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------- Mission & Vision */
export function Mission() {
  return (
    <section className="section section--tint" id="mission">
      <div className="container">
        <div className="center">
          <p className="eyebrow">{mission.eyebrow}</p>
          <h2 className="h2">{mission.title}</h2>
        </div>

        <div className="mission__grid">
          {mission.items.map((item) => {
            const Icon = icons[item.icon];
            return (
              <article className="mission__card" key={item.heading}>
                <span className="area__icon">
                  <Icon size={28} strokeWidth={1.75} />
                </span>
                <h3>{item.heading}</h3>
                <p>{item.body}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------- Core values */
export function CoreValues() {
  return (
    <section className="section" id="values">
      <div className="container">
        <div className="center">
          <p className="eyebrow">{coreValues.eyebrow}</p>
          <h2 className="h2">{coreValues.title}</h2>
        </div>

        <ol className="values__grid">
          {coreValues.items.map((v, i) => (
            <li className="value" key={v.name}>
              <span className="value__num">{String(i + 1).padStart(2, '0')}</span>
              <h3>{v.name}</h3>
              <p>{v.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ What we do */
export function WhatWeDo() {
  return (
    <section className="section section--tint" id="what-we-do">
      <div className="container">
        <div className="center">
          <p className="eyebrow">{whatWeDo.eyebrow}</p>
          <h2 className="h2">{whatWeDo.title}</h2>
          <p style={{ marginBottom: 0 }}>{whatWeDo.body}</p>
        </div>

        <ol className="work__grid">
          {whatWeDo.items.map((item, i) => (
            <li className="work" key={item.title}>
              <span className="work__num">{i + 1}</span>
              <div>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------ Strategic pillars */
export function StrategicPillars() {
  return (
    <section className="section strategy" id="strategic-pillars">
      <div className="container">
        <div className="center">
          <p className="eyebrow">{strategicPillars.eyebrow}</p>
          <h2 className="h2">{strategicPillars.title}</h2>
        </div>

        <div className="strategy__grid">
          {strategicPillars.items.map((item) => (
            <article className="strategy__card" key={item.label}>
              <span className="strategy__label" aria-hidden="true">{item.label}</span>
              <h3>{item.title}</h3>
              {item.body && <p className="strategy__lead">{item.body}</p>}
              <p className="strategy__activities">Our activities include:</p>
              <ul className="strategy__list">
                {item.points.map((pt) => (
                  <li key={pt}>
                    <Check size={17} strokeWidth={2.5} /> {pt}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------- Focus areas, reference's 2×2 grid */
export function FocusAreas() {
  return (
    <section className="section" id="focus-areas">
      <div className="container">
        <div className="areas__intro center">
          <p className="eyebrow">{focusAreas.eyebrow}</p>
          <h2 className="h2">{focusAreas.title}</h2>
          <p style={{ marginBottom: 0 }}>{focusAreas.body}</p>
        </div>

        <div className="areas__grid">
          {focusAreas.items.map((item) => {
            const Icon = icons[item.icon];
            return (
              <article className="area" key={item.title}>
                <span className="area__icon">
                  <Icon size={30} strokeWidth={1.75} />
                </span>
                <div>
                  <span className="area__tag">{item.tag}</span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------- Programmes (carousel) */
export function Programmes() {
  const [index, setIndex] = useState(0);
  const perView = usePerView();
  const maxIndex = Math.max(0, programmes.items.length - perView);
  const clamped = Math.min(index, maxIndex);

  return (
    <section className="section section--tint" id="programmes">
      <div className="container">
        <div className="projects__head">
          <div>
            <p className="eyebrow">{programmes.eyebrow}</p>
            <h2 className="h2">{programmes.title}</h2>
          </div>
          <p>{programmes.body}</p>
        </div>

        <div className="carousel">
          <div
            className="carousel__track"
            style={{ transform: `translateX(calc(-${clamped} * (100% + 26px) / ${perView}))` }}
          >
            {programmes.items.map((p) => (
              <article className="carousel__cell" key={p.title}>
                <Img
                  className="project__img"
                  src={p.img}
                  alt={`AYN programme: ${p.title}`}
                  sizes="(max-width: 760px) 86vw, (max-width: 1024px) 44vw, 360px"
                />
                <div className="project__body">
                  <h3>{p.title}</h3>
                  <p>{p.body}</p>
                  <div className="project__foot">
                    <span className="project__amount">
                      <b>{p.tag}</b>
                    </span>
                    <span className="project__go" aria-hidden="true">
                      <ArrowRight size={18} />
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="carousel__nav">
          <button
            className="carousel__btn"
            aria-label="Previous programmes"
            disabled={clamped === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
          >
            <ChevronLeft size={22} />
          </button>
          <button
            className="carousel__btn"
            aria-label="Next programmes"
            disabled={clamped >= maxIndex}
            onClick={() => setIndex((i) => Math.min(maxIndex, i + 1))}
          >
            <ChevronRight size={22} />
          </button>
        </div>
      </div>
    </section>
  );
}

/**
 * Cards visible at once, matching the CSS breakpoints.
 *
 * Starts at the desktop value on both sides of hydration and measures in an
 * effect. Reading window.innerWidth during the first render would mean the
 * prerendered HTML (rendered in Node, where there is no window) and a phone's
 * first render disagree about the track's transform, which React has to
 * notice and patch. The carousel is a horizontal scroller on small screens
 * anyway, so nothing is visibly wrong for the one frame before the effect.
 */
const PER_VIEW_SSR = 3;

function usePerView() {
  const [n, setN] = useState(PER_VIEW_SSR);

  useEffect(() => {
    const onResize = () => setN(perViewFor());
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return n;
}

function perViewFor() {
  if (typeof window === 'undefined') return PER_VIEW_SSR;
  if (window.innerWidth <= 760) return 1;
  if (window.innerWidth <= 1024) return 2;
  return PER_VIEW_SSR;
}

/* ------------------------------------------------------------------- Team */
/**
 * Shared loading / error / empty furniture for the database-backed sections.
 *
 * An empty table and a failed request are different things and must not look
 * the same: a visitor seeing nothing should know whether there is nothing to
 * show or whether the site is broken.
 */
function SectionState({ state, error, empty, onRetry }) {
  if (state === 'loading') {
    return (
      <div className="vol-loading" role="status" aria-live="polite">
        <Loader2 size={26} className="spin" />
        <span className="sr-only">Loading…</span>
      </div>
    );
  }
  if (state === 'error') {
    return (
      <div className="placeholder">
        <p>That didn’t load. {error}</p>
        {onRetry && (
          <button className="btn btn--outline-navy" type="button" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  }
  return <div className="placeholder">{empty}</div>;
}

/** Initials for someone with no photo, so a card never renders a broken image. */
const initialsOf = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

export function Team() {
  const { state, data, error, reload } = useRemote(() => getLeadership({ kind: 'leadership' }), []);

  return (
    <section className="section" id="team">
      <div className="container">
        <div className="center">
          <p className="eyebrow">{team.eyebrow}</p>
          <h2 className="h2">{team.title}</h2>
        </div>

        {state !== 'ready' ? (
          <SectionState
            state={state}
            error={error}
            onRetry={reload}
            empty={
              <>
                <UsersRound size={30} strokeWidth={1.5} />
                <p>Team profiles will appear here once they are published.</p>
              </>
            }
          />
        ) : (
          <div className="team__grid team__grid--five">
            {data.map((m) => {
              const photo = publicMediaUrl(m.photo_path);
              return (
                <article className="member" key={m.id}>
                  {photo ? (
                    <img
                      className="member__img"
                      src={photo}
                      alt={`${m.full_name}${m.role_title ? ', ' + m.role_title : ''} at African Youth Nexus`}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <div className="member__avatar" aria-hidden="true">
                      <span>{m.initials || initialsOf(m.full_name)}</span>
                    </div>
                  )}
                  <div className="member__body">
                    <h3>{m.full_name}</h3>
                    <p className="member__role">{m.role_title}</p>
                    {m.country && (
                      <p className="member__country">
                        <MapPin size={13} /> {m.country}
                      </p>
                    )}
                    {m.bio && <p className="member__bio">{m.bio}</p>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * One portrait card, for the board and the country ambassadors alike.
 *
 * The two data sources name the same fields differently: a published row in
 * public.leadership has full_name/role_title/photo_path, the fallback list in
 * content.js has name/role/img. `fromDb` says which, and nothing downstream
 * has to care.
 */
function AmbassadorCard({ member: m, fromDb }) {
  const photo = fromDb ? publicMediaUrl(m.photo_path) : m.img;
  const name = fromDb ? m.full_name : m.name;
  const role = fromDb ? m.role_title : m.role;
  const initials = fromDb ? (m.initials || initialsOf(m.full_name)) : m.initials;

  return (
    <article className="amb-card">
      <div className="amb-card__img-wrap">
        {photo ? (
          <Img
            className="amb-card__img"
            src={photo}
            alt={name}
            sizes="(max-width: 760px) 70vw, (max-width: 1024px) 44vw, 280px"
          />
        ) : (
          <div className="amb-card__fallback" aria-hidden="true">
            <span>{initials}</span>
          </div>
        )}
      </div>
      <div className="amb-card__body">
        <span className="amb-card__role">{role}</span>
        <h3 className="amb-card__name">{name}</h3>
        {(m.flag || m.country) && (
          <p className="amb-card__country">
            {m.flag && <span className="amb-card__flag">{m.flag}</span>}
            {m.country}
          </p>
        )}
        {m.bio && <p className="amb-card__bio">{m.bio}</p>}
      </div>
    </article>
  );
}

/**
 * Published ambassador rows, split into the board and the country
 * representatives.
 *
 * Both sections read the same `kind: 'ambassador'` rows and fall back to the
 * same two lists in content.js, so the split is done once here. They are
 * never on the same page, so fetching per section costs nothing.
 */
function useAmbassadorSplit(fallback) {
  const { state, data, error, reload } = useRemote(() => getLeadership({ kind: 'ambassador' }), []);
  const rows = (state === 'ready' && data.length > 0) ? data : null;

  return {
    state,
    error,
    reload,
    fromDb: Boolean(rows),
    members: rows
      ? rows.filter((m) => isCountryAmbassador(m.role_title) === fallback.countries)
      : fallback.members,
  };
}

export function Ambassadors() {
  // Office holders only. Country ambassadors are shown with the ambassadors
  // and mentors on /volunteers; see isCountryAmbassador in lib/board-order.js.
  const { state, error, reload, fromDb, members } = useAmbassadorSplit({
    countries: false,
    members: ambassadors.members,
  });

  // Leadership order, not alphabetical and not insertion order: president,
  // vice president, secretary general, the rest of the office holders, then
  // everyone else. Applied to whichever source is in play so the section
  // reads the same whether it is coming from the database or the fallback
  // list. See lib/board-order.js to add a position.
  const list = sortBoard(members, (m) => (fromDb ? m.role_title : m.role));
  const [showAll, setShowAll] = useState(false);

  const INITIAL_COUNT = 8;
  const hasMore = list.length > INITIAL_COUNT;
  const visibleList = showAll ? list : list.slice(0, INITIAL_COUNT);

  const renderCard = (m, i) => (
    <AmbassadorCard key={fromDb ? m.id : i} member={m} fromDb={fromDb} />
  );

  return (
    <section className="section section--tint" id="ambassadors">
      <div className="container">
        <div className="center">
          <p className="eyebrow">{ambassadors.eyebrow}</p>
          <h2 className="h2">{ambassadors.title}</h2>
          <p>{ambassadors.body}</p>
          <p className="amb-pointer">
            {ambassadors.ambassadorsNote}{' '}
            <Link to={ambassadors.ambassadorsLink.href}>
              {ambassadors.ambassadorsLink.label} <ArrowRight size={15} />
            </Link>
          </p>
        </div>

        {state === 'loading' && (
          <div className="vol-loading" role="status" aria-live="polite">
            <Loader2 size={26} className="spin" />
            <span className="sr-only">Loading…</span>
          </div>
        )}

        {state === 'error' && (
          <SectionState state={state} error={error} onRetry={reload} empty={null} />
        )}

        {state !== 'loading' && (
          <>
            {/* Desktop grid: with see more */}
            <div className="ambassadors__grid ambassadors__grid--desktop" style={{ marginTop: '2.5rem' }}>
              {visibleList.map((m, i) => renderCard(m, i))}
            </div>

            {/* Desktop see more / see less */}
            {hasMore && (
              <div className="amb-see-more ambassadors__grid--desktop">
                <button
                  className="btn btn--outline-navy"
                  onClick={() => setShowAll(v => !v)}
                >
                  {showAll
                    ? 'See less'
                    : `See ${list.length - INITIAL_COUNT} more member${list.length - INITIAL_COUNT > 1 ? 's' : ''}`}
                </button>
              </div>
            )}

            {/* Mobile horizontal scroll carousel: always shows all */}
            <div className="amb-scroll" aria-label="Board of Directors">
              {list.map((m, i) => renderCard(m, i))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/**
 * Country ambassadors, for /volunteers.
 *
 * Deliberately not on the home page: the board is the leadership the home
 * page introduces, and these are the people who run AYN in each country,
 * which is what somebody on the ambassadors page came to see. Ordered as
 * content.js lists them, which is the order they were appointed, rather than
 * by board rank, which means nothing here.
 */
export function CountryAmbassadors() {
  const { state, error, reload, fromDb, members } = useAmbassadorSplit({
    countries: true,
    members: countryAmbassadors.members,
  });

  if (state === 'ready' && members.length === 0) return null;

  return (
    <section className="section" id="country-ambassadors">
      <div className="container">
        <div className="center">
          <p className="eyebrow">{countryAmbassadors.eyebrow}</p>
          <h2 className="h2">{countryAmbassadors.title}</h2>
          <p style={{ marginBottom: 0 }}>{countryAmbassadors.body}</p>
        </div>

        {state === 'loading' && (
          <div className="vol-loading" role="status" aria-live="polite">
            <Loader2 size={26} className="spin" />
            <span className="sr-only">Loading…</span>
          </div>
        )}

        {state === 'error' && (
          <SectionState state={state} error={error} onRetry={reload} empty={null} />
        )}

        {state !== 'loading' && (
          <>
            <div
              className="ambassadors__grid ambassadors__grid--desktop"
              style={{ marginTop: '2.5rem' }}
            >
              {members.map((m, i) => (
                <AmbassadorCard key={fromDb ? m.id : i} member={m} fromDb={fromDb} />
              ))}
            </div>

            {/* Mobile scroll carousel, same pattern as the board. */}
            <div className="amb-scroll" aria-label="Country ambassadors">
              {members.map((m, i) => (
                <AmbassadorCard key={fromDb ? m.id : i} member={m} fromDb={fromDb} />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- Cohort */
export function Cohort() {
  const bgWidth = useBackgroundWidth();

  return (
    <section
      className="help"
      id="cohort"
      style={{ backgroundImage: `url('${variantAtLeast(cohort.background, bgWidth)}')` }}
    >
      <div className="container">
        <div className="cohort__inner">
          <h2 className="h2" style={{ color: 'var(--white)', marginBottom: '12px' }}>
            {cohort.title}
          </h2>
          <p style={{ color: 'rgba(255,255,255,.88)', margin: '0 0 0', maxWidth: '580px' }}>
            {cohort.body}
          </p>

          <ul className="cohort__stats">
            {cohort.stats.map((s) => (
              <li key={s.label}>
                <b>{s.value}</b>
                <span>{s.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- Get involved */
export function GetInvolved() {
  // Three tiers, in the order someone moves through them: a free account,
  // then paid membership, then volunteering, which the first two gate.
  const blocks = [
    { data: generalCommunity, id: 'community', icon: MessageCircle },
    { data: membership, id: 'join', icon: Users },
    { data: volunteer, id: 'volunteer', icon: HandHeart },
  ];

  return (
    <section className="section section--tint" id="nexus">
      <div className="container">
        <div className="center nexus__intro">
          <p className="eyebrow">{nexus.eyebrow}</p>
          <h2 className="h2">{nexus.title}</h2>
          {nexus.body.split('\n\n').map((para) => (
            <p key={para.slice(0, 32)}>{para}</p>
          ))}
        </div>

        <div className="involve__grid">
        {blocks.map(({ data, id, icon: Icon }) => (
          <article className="involve" id={id} key={id}>
            <span className="area__icon">
              <Icon size={30} strokeWidth={1.75} />
            </span>
            <p className="eyebrow">{data.eyebrow}</p>
            <h2 className="h2">{data.title}</h2>
            <p>{data.body}</p>

            <ul className="involve__list">
              {data.points.map((pt) => (
                <li key={pt}>
                  <Check size={17} strokeWidth={2.5} /> {pt}
                </li>
              ))}
            </ul>

            {/* An in-app route must go through the router, or the CTA costs
                a full page reload, on a slow connection that is seconds. */}
            {data.cta.href.startsWith('/') && !data.cta.href.startsWith('/#') ? (
              <Link className="btn btn--crimson" to={data.cta.href}>
                {data.cta.label} <ArrowRight size={18} />
              </Link>
            ) : (
              <a className="btn btn--crimson" href={data.cta.href}>
                {data.cta.label} <ArrowRight size={18} />
              </a>
            )}
            <p className="involve__note">{data.note}</p>
          </article>
        ))}
        </div>

        <p className="nexus__signoff">{nexus.signoff}</p>
      </div>
    </section>
  );
}

/* --------------------------------- Testimonials, reference ribbon cards */
export function Testimonials() {
  const { state, data, error, reload } = useRemote(() => getTestimonials(), []);
  const [showAll, setShowAll] = useState(false);

  if (state === 'empty') return null;

  const renderCard = (t) => (
    <figure className="quote" key={t.id} style={{ margin: 0 }}>
      <span className="quote__ribbon">
        <Quote size={34} fill="currentColor" strokeWidth={0} />
      </span>
      {t.rating > 0 && (
        <div className="quote__stars">
          {Array.from({ length: t.rating }, (_, i) => (
            <Star key={i} size={15} fill="currentColor" strokeWidth={0} />
          ))}
        </div>
      )}
      <blockquote className="quote__text">{t.quote}</blockquote>
      <figcaption className="quote__author">
        <span className="quote__id">
          <span className="quote__id-avatar">
            {t.author_name ? t.author_name.split(' ').map(w => w[0]).slice(0,2).join('') : 'AYN'}
          </span>
          <span className="quote__id-info">
            <strong>{t.author_name}</strong>
            <span>{t.author_role || 'AYN Cohort Member'}</span>
          </span>
        </span>
      </figcaption>
    </figure>
  );

  return (
    <section className="section">
      <div className="container">
        <div className="center">
          <p className="eyebrow">{testimonials.eyebrow}</p>
          <h2 className="h2">{testimonials.title}</h2>
        </div>

        {state !== 'ready' ? (
          <SectionState state={state} error={error} onRetry={reload} empty={null} />
        ) : (
          <>
            {/* Desktop: show all in grid */}
            <div className="quotes__grid quotes__grid--desktop">
              {data.map(renderCard)}
            </div>

            {/* Mobile: show first 2, expand on tap */}
            <div className="quotes__grid quotes__grid--mobile">
              {(showAll ? data : data.slice(0, 2)).map(renderCard)}
            </div>
            {data.length > 2 && (
              <div className="show-more">
                <button
                  className="btn btn--outline-navy"
                  onClick={() => setShowAll(v => !v)}
                >
                  {showAll ? 'Show less' : `Show ${data.length - 2} more reviews`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

const prettyDate = (value) =>
  value
    ? new Date(value).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '';

/**
 * Shared card used by both Events and Blog.
 *
 * An item with an `href` becomes a real link. Blog cards used to be dead
 * text, which meant the articles had no path in from the home page, nothing
 * for a reader to click and nothing for a crawler to follow.
 */
function PostGrid({ items }) {
  return (
    <div className="posts__grid">
      {items.map((p) => {
        const img = publicMediaUrl(p.image_path);
        const inner = (
          <>
            {img ? (
              <Img
                className="post__img"
                src={img}
                alt=""
                sizes="(max-width: 760px) 90vw, (max-width: 1024px) 45vw, 360px"
              />
            ) : (
              <div className="post__img post__img--blank" aria-hidden="true" />
            )}
            <div className="post__meta">
              <span className="post__rule" />
              <span className="post__dot" />
              <span className="post__date">{p.date}</span>
            </div>
            <h3>{p.title}</h3>
            {p.summary && <p className="post__excerpt">{p.summary}</p>}
            {p.href && (
              <span className="vol-card__link">
                Read article <ArrowRight size={15} />
              </span>
            )}
          </>
        );

        return p.href ? (
          <article className="post post--linked" key={p.id}>
            <Link className="post__link" to={p.href}>
              {inner}
            </Link>
          </article>
        ) : (
          <article className="post" key={p.id}>
            {inner}
          </article>
        );
      })}
    </div>
  );
}

/* ----------------------------------------------------------------- Events */
export function Events() {
  const { state, data, error, reload } = useRemote(() => getEvents({ limit: 6 }), []);

  // Event schema, built only from rows that actually carry a start date,
  // eventSchema() returns null otherwise rather than inventing one.
  useJsonLd('events', state === 'ready' ? (data ?? []).map(eventSchema).filter(Boolean) : []);

  return (
    <section className="section section--tint" id="events">
      <div className="container">
        <div className="center">
          <p className="eyebrow">{events.eyebrow}</p>
          <h2 className="h2">{events.title}</h2>
        </div>

        {state !== 'ready' ? (
          <SectionState
            state={state}
            error={error}
            onRetry={reload}
            empty={
              <>
                <CalendarDays size={30} strokeWidth={1.5} />
                <p>No events are scheduled right now. Check back soon.</p>
              </>
            }
          />
        ) : (
          <PostGrid
            items={data.map((e) => ({
              id: e.id,
              title: e.title,
              image_path: e.image_path,
              summary: e.summary,
              date: [prettyDate(e.starts_at), e.location].filter(Boolean).join(' · '),
            }))}
          />
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- Blog */
export function Blog() {
  const { state, data, error, reload } = useRemote(() => getPosts({ limit: 3 }), []);

  return (
    <section className="section" id="blog">
      <div className="container">
        <div className="center">
          <p className="eyebrow">{blog.eyebrow}</p>
          <h2 className="h2">{blog.title}</h2>
        </div>

        {state !== 'ready' ? (
          <SectionState
            state={state}
            error={error}
            onRetry={reload}
            empty={
              <>
                <Newspaper size={30} strokeWidth={1.5} />
                <p>No articles have been published yet.</p>
              </>
            }
          />
        ) : (
          <>
            <PostGrid
              items={data.map((p) => ({
                id: p.id,
                title: p.title,
                image_path: p.image_path,
                summary: p.excerpt,
                href: `/blog/${p.slug}`,
                date: [prettyDate(p.published_at), p.category].filter(Boolean).join(' · '),
              }))}
            />
            {/* Not .show-more: that class is mobile-only furniture for the
                testimonials strip and is display:none on desktop. */}
            <div className="posts__more">
              <Link className="btn btn--outline-navy" to="/blog">
                All articles <ArrowRight size={18} />
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- Contact */
const EMPTY_CONTACT = { name: '', email: '', country: '', subject: '', message: '' };

export function Contact() {
  const [form, setForm] = useState(EMPTY_CONTACT);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNote('');
    setBusy(true);

    const { error: err } = await submitContact(form);
    setBusy(false);

    if (err) {
      setError(`We couldn’t send that: ${err}`);
      return;
    }
    setForm(EMPTY_CONTACT);
    setNote('Thank you. Your message is with the team. We reply by email.');
  };

  return (
    <section className="section section--tint" id="contact">
      <div className="container">
        <div className="contact__panel">
          <form className="contact__form" onSubmit={onSubmit}>
            <p className="eyebrow">{contact.eyebrow}</p>
            <h2 className="h2">{contact.title}</h2>

            <div className="contact__row">
              <input
                type="text" name="name" placeholder="Name" aria-label="Name" required
                value={form.name} onChange={set('name')}
              />
              <input
                type="email" name="email" placeholder="Email" aria-label="Email" required
                value={form.email} onChange={set('email')}
              />
            </div>
            <div className="contact__row">
              <input
                type="text" name="country" placeholder="Country" aria-label="Country"
                value={form.country} onChange={set('country')}
              />
              <select name="subject" aria-label="Subject" value={form.subject} onChange={set('subject')}>
                <option value="" disabled>
                  Subject
                </option>
                {contact.subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              name="message" placeholder="Message" aria-label="Message" required
              value={form.message} onChange={set('message')}
            />

            <button className="btn btn--crimson" type="submit" disabled={busy}>
              {busy && <Loader2 size={18} className="spin" />}
              {busy ? 'Sending…' : 'Send Message'}
            </button>
            {error && (
              <p className="auth-card__error" role="alert">
                {error}
              </p>
            )}
            {note && (
              <p className="contact__note" role="status">
                {note}
              </p>
            )}
          </form>

          <div className="contact__info">
            <p className="eyebrow">{contact.panelEyebrow}</p>
            <h3>{contact.panelTitle}</h3>
            <p>{contact.panelBody}</p>

            {/* Clickable on a phone, which is how most AYN visitors arrive. */}
            <ul className="contact__list">
              <li>
                <Mail size={17} /> <a href={`mailto:${site.email}`}>{site.email}</a>
              </li>
              <li>
                <Phone size={17} />{' '}
                <a href={`tel:${site.phone.replace(/\s+/g, '')}`}>{site.phone}</a>
              </li>
              <li>
                <MapPin size={17} /> {site.locations[0]}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
