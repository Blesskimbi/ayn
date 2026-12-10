import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  MapPin,
  Phone,
  Linkedin,
  Facebook,
  Instagram,
  ChevronDown,
  ArrowRight,
  Menu,
  X,
  ChevronUp,
  UserRound,
  LogOut,
  LayoutDashboard,
  MessageCircle,
  ArrowUpRight,
} from 'lucide-react';
import { site, nav, footer } from '../data/content.js';
import { useAuth } from '../lib/auth.jsx';
import { signOut } from '../lib/api.js';

/**
 * Width at which the nav collapses into the drawer. Must match the
 * `@media (max-width: 1024px)` blocks in styles.css: below this the submenu
 * parents become disclosures instead of links, and that behaviour is decided
 * in JS while the layout is decided in CSS.
 */
const DRAWER_BREAKPOINT = 1024;

/* ---------------------------------------------------------------- Top bar */
const ICONS = { Linkedin, Facebook, Instagram };

/** Only accounts that actually exist. A blank url means the icon is skipped. */
function liveSocials() {
  return (site.socials ?? []).filter((x) => x.url && ICONS[x.icon]);
}

/**
 * Utility bar. Carries the two things a visitor can act on — email us, or
 * join the community — rather than padding the row with a map pin labelled
 * "distributed team" and three links pointing at "#".
 */
export function TopBar() {
  const socials = liveSocials();
  const wa = site.whatsappUrl;
  const waReady = Boolean(wa) && !wa.includes('REPLACE_ME');

  // With no WhatsApp link and no live accounts there is nothing to put on the
  // right, so centre the address instead of leaving it stranded at one edge.
  const solo = !waReady && socials.length === 0;

  return (
    <div className="topbar">
      <div className={`container topbar__inner${solo ? ' topbar__inner--solo' : ''}`}>
        <a className="topbar__link" href={`mailto:${site.email}`}>
          <Mail size={15} />
          <span>{site.email}</span>
        </a>

        {!solo && (
        <div className="topbar__right">
          {waReady && (
            <a className="topbar__cta" href={wa} target="_blank" rel="noreferrer noopener">
              <MessageCircle size={15} />
              <span>Join our WhatsApp community</span>
              <ArrowUpRight size={14} />
            </a>
          )}

          {socials.length > 0 && (
            <div className="topbar__socials">
              {socials.map(({ label, icon, url }) => {
                const Icon = ICONS[icon];
                return (
                  <a key={label} href={url} target="_blank" rel="noreferrer noopener" aria-label={label}>
                    <Icon size={16} />
                  </a>
                );
              })}
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Brand mark */
function Wordmark({ footer: isFooter = false }) {
  if (isFooter) {
    return (
      <div className="brand brand--footer">
        <img className="brand__logo" src="/img/ayn-logo.jpeg" alt="African Youth Nexus" />
      </div>
    );
  }
  return (
    <Link className="brand" to="/" aria-label="African Youth Nexus — home">
      <img className="brand__logo" src="/img/ayn-logo.jpeg" alt="African Youth Nexus" />
    </Link>
  );
}

/* ----------------------------------------------------- Log in / Sign up */
/**
 * Signed out: links to the real sign-in and sign-up routes.
 * Signed in: a link to the profile plus sign-out. Role comes from
 * public.profiles, never from user metadata.
 */
function AuthButtons({ onNavigate }) {
  const { user, profile, isStaff, loading } = useAuth();
  const navigate = useNavigate();

  if (loading) return <div className="auth" aria-hidden="true" />;

  if (user) {
    const label = profile?.full_name?.split(' ')[0] || 'My profile';
    // Labels sit in their own span so narrow screens can drop them and leave
    // the icon. The title and aria-label stay either way, so the control
    // keeps its accessible name when the text is hidden.
    return (
      <div className="auth">
        {isStaff && (
          <Link
            className="auth__login"
            to="/admin"
            onClick={onNavigate}
            title="Admin dashboard"
            aria-label="Admin dashboard"
          >
            <LayoutDashboard size={16} />
            <span className="auth__label">Admin</span>
          </Link>
        )}
        <Link
          className="auth__login"
          to="/profile"
          onClick={onNavigate}
          title={`Signed in as ${profile?.full_name || label}`}
          aria-label="My profile"
        >
          <UserRound size={16} />
          <span className="auth__label">{label}</span>
        </Link>
        <button
          className="btn btn--crimson auth__signup"
          title="Sign out"
          aria-label="Sign out"
          onClick={async () => {
            await signOut();
            onNavigate?.();
            navigate('/');
          }}
        >
          <LogOut size={16} />
          <span className="auth__label">Sign out</span>
        </button>
      </div>
    );
  }

  return (
    <div className="auth">
      <Link className="auth__login" to="/signin" onClick={onNavigate}>
        Log in
      </Link>
      <Link className="btn btn--crimson auth__signup" to="/signup" onClick={onNavigate}>
        Sign Up
      </Link>
    </div>
  );
}

/* ----------------------------------------------------------------- Header */
export function Header() {
  const [open, setOpen] = useState(false);
  const [openSub, setOpenSub] = useState(null);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    const onResize = () => window.innerWidth > DRAWER_BREAKPOINT && setOpen(false);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // On mobile a parent link opens its submenu instead of navigating.
  const handleParent = (e, label) => {
    if (window.innerWidth > DRAWER_BREAKPOINT) return;
    e.preventDefault();
    setOpenSub((cur) => (cur === label ? null : label));
  };

  return (
    <>
      <header className="header">
        <div className="container header__inner">
          <Wordmark />

          <button
            className="nav-toggle"
            aria-expanded={open}
            aria-controls="primary-nav"
            aria-label={open ? 'Close navigation' : 'Open navigation'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>

          <nav id="primary-nav" className={`nav${open ? ' is-open' : ''}`} aria-label="Primary">
            {nav.map((item, i) => (
              <div
                key={item.label}
                className={[
                  'nav__item',
                  i === 0 ? 'nav__item--active' : '',
                  item.children ? 'nav__item--has-sub' : '',
                  openSub === item.label ? 'is-open' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <Link
                  className="nav__link"
                  to={item.href}
                  // In the drawer this link is a disclosure, not a destination,
                  // so say which state it is in rather than leaving it silent.
                  aria-expanded={item.children ? openSub === item.label : undefined}
                  onClick={(e) => {
                    if (item.children) handleParent(e, item.label);
                    else setOpen(false);
                  }}
                >
                  {item.label}
                  {item.children && <ChevronDown className="nav__chev" size={15} />}
                </Link>

                {item.children && (
                  <div className="nav__sub">
                    {item.children.map((child) => (
                      <Link key={child.label} to={child.href} onClick={() => setOpen(false)}>
                        {child.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* Inside the drawer on mobile; the desktop copy sits beside it. */}
            <AuthButtons onNavigate={() => setOpen(false)} />
          </nav>

          <AuthButtons />
        </div>

        {/*
          Inside .header on purpose. .header is position: sticky with a z-index,
          so it opens a stacking context; a backdrop outside it would paint over
          the whole header — drawer included — and eat every tap on a nav link.
          As a sibling of .nav it just sits under the drawer, as intended.
        */}
        <div className={`nav-backdrop${open ? ' is-open' : ''}`} onClick={() => setOpen(false)} />
      </header>
    </>
  );
}

/* ----------------------------------------------------------------- Footer */
export function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__top">
          <div className="footer__col footer__about">
            <Wordmark footer />
            <p>{footer.blurb}</p>
            {liveSocials().length > 0 && (
              <div className="footer__socials">
                {liveSocials().map(({ label, icon, url }) => {
                  const Icon = ICONS[icon];
                  return (
                    <a key={label} href={url} target="_blank" rel="noreferrer noopener" aria-label={label}>
                      <Icon size={17} />
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          <div className="footer__col">
            <h2>Explore</h2>
            <ul className="footer__links">
              {footer.explore.map((l) => (
                <li key={l.label}>
                  <Link to={l.href}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="footer__col">
            <h2>Get Involved</h2>
            <ul className="footer__links">
              {footer.involve.map((l) => (
                <li key={l.label}>
                  <Link to={l.href}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="footer__col">
            <h2>Contact</h2>
            <ul className="footer__contact">
              <li>
                <Mail size={16} />
                <a href={`mailto:${site.email}`}>{site.email}</a>
              </li>
              <li>
                <Phone size={16} />
                <a href={`tel:${site.phone.replace(/\s+/g, '')}`}>{site.phone}</a>
              </li>
              <li>
                <MapPin size={16} />
                <span>{site.locations[0]}</span>
              </li>
            </ul>
            <Link className="btn btn--crimson footer__cta" to="/signup">
              Join AYN <ArrowRight size={16} />
            </Link>
          </div>
        </div>

        <div className="footer__bottom">
          <p suppressHydrationWarning>
            © {new Date().getFullYear()} African Youth Nexus. All rights reserved.
          </p>
          <p className="footer__credit">
            Designed by{' '}
            <a href="https://blesskimbi.com" target="_blank" rel="noreferrer noopener">
              blesskimbi
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------- Back to top */
export function ToTop() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 500);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <button
      className={`to-top${show ? ' is-visible' : ''}`}
      aria-label="Back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    >
      <ChevronUp size={20} />
    </button>
  );
}
