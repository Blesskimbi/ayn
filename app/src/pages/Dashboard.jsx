import { useCallback, useEffect, useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  CreditCard,
  ExternalLink,
  HandHeart,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  ShieldCheck,
  UserCircle,
} from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import {
  getMyMembership,
  getMyVolunteerProfile,
  setCommunityOptIn,
  signOut,
} from '../lib/api.js';
import { membershipState, volunteerState } from '../lib/membership.js';
import { site } from '../data/content.js';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';

/**
 * The signed-in account's home.
 *
 * This page exists because "/profile" used to open the ambassador profile
 * form directly, which quietly said that creating an account and
 * volunteering for AYN were the same act. They are three separate things,
 * and this is where a person can see which of them they have:
 *
 *   1. a free account, and the general WhatsApp community
 *   2. official membership, which carries a registration fee
 *   3. volunteering, which requires 2
 *
 * Every status shown here is read from the database. Nothing is inferred from
 * what the person did in this browser.
 */

function Chip({ tone, Icon, children }) {
  return (
    <span className={`status-chip status-chip--${tone}`}>
      <Icon size={15} /> {children}
    </span>
  );
}

function Card({ title, eyebrow, Icon, children, locked = false }) {
  return (
    <article className={`dash-card${locked ? ' dash-card--locked' : ''}`}>
      <div className="dash-card__head">
        <span className="dash-card__icon">
          <Icon size={22} strokeWidth={1.75} />
        </span>
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="dash-card__title">{title}</h2>
        </div>
      </div>
      {children}
    </article>
  );
}

export default function Dashboard() {
  useSeo(pageMeta('/profile'));

  const { user, profile, communityOptIn, loading: authLoading, configured, refreshProfile } = useAuth();

  const [membership, setMembership] = useState(null);
  const [volunteerRow, setVolunteerRow] = useState(null);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  const [optingIn, setOptingIn] = useState(false);

  const load = useCallback(async () => {
    const [{ data: m, error: mErr }, { data: v }] = await Promise.all([
      getMyMembership(),
      // A volunteer profile only exists for a paid member, but an account
      // that predates this flow may still have one, so always ask.
      getMyVolunteerProfile(),
    ]);
    if (mErr) setError(mErr);
    setMembership(m ?? null);
    setVolunteerRow(v ?? null);
    setState('ready');
  }, []);

  useEffect(() => {
    if (!user) return;
    load();
  }, [user, load]);

  if (authLoading) {
    return (
      <section className="section">
        <div className="container vol-loading">
          <Loader2 size={26} className="spin" />
        </div>
      </section>
    );
  }

  if (!user) return <Navigate to="/signin" replace state={{ from: '/profile' }} />;

  const member = membershipState(membership);
  const vol = volunteerState(volunteerRow);
  const waUrl = site.whatsappUrl;
  const waReady = Boolean(waUrl) && !waUrl.includes('REPLACE_ME');

  const toggleCommunity = async () => {
    setOptingIn(true);
    const { error: err } = await setCommunityOptIn(!communityOptIn);
    setOptingIn(false);
    if (err) setError(err);
    else refreshProfile();
  };

  return (
    <>
      <section className="page-head">
        <div className="container">
          <p className="eyebrow">Your account</p>
          <h1 className="h2">{profile?.full_name || 'Welcome'}</h1>
          <p>{user.email}</p>
        </div>
      </section>

      <section className="section">
        <div className="container profile-wrap">
          {!configured && (
            <p className="auth-card__error">Supabase is not configured, so nothing can be loaded.</p>
          )}
          {error && <p className="auth-card__error" role="alert">{error}</p>}

          {state === 'loading' ? (
            <div className="vol-loading">
              <Loader2 size={26} className="spin" />
            </div>
          ) : (
            <>
              {/* Both statuses, side by side, because they are different
                  things and someone can hold one without the other. */}
              <div className="status-row">
                <Chip tone={member.tone} Icon={member.isPaid ? BadgeCheck : ShieldCheck}>
                  {member.label}
                </Chip>
                {member.isPaid && (
                  <Chip tone="ok" Icon={CreditCard}>Paid</Chip>
                )}
                {volunteerRow && (
                  <Chip tone={vol.tone} Icon={HandHeart}>{vol.label}</Chip>
                )}
              </div>

              <div className="dash-grid">
                {/* ------------------------------------------- free tier */}
                <Card eyebrow="Free" title="General community" Icon={MessageCircle}>
                  <p>
                    The AYN WhatsApp community is free and open to everyone with an account.
                    Cohort announcements, reading discussions and session reminders happen there.
                  </p>

                  <label className="consent">
                    <input
                      type="checkbox"
                      checked={communityOptIn}
                      disabled={optingIn || !configured}
                      onChange={toggleCommunity}
                    />
                    <span>I want to be part of the AYN General Community.</span>
                  </label>

                  {communityOptIn && waReady && (
                    <a
                      className="btn btn--whatsapp"
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      <img
                        src="/img/whatsapp-logo.svg"
                        alt=""
                        width="18"
                        height="18"
                        style={{ filter: 'brightness(0) saturate(100%) invert(27%) sepia(51%) saturate(500%) hue-rotate(100deg)' }}
                      />
                      Open the WhatsApp community <ExternalLink size={15} />
                    </a>
                  )}

                  {communityOptIn && !waReady && (
                    <p className="admin-dim">
                      The community invite link is being set up. Check back shortly.
                    </p>
                  )}

                  {!communityOptIn && (
                    <p className="admin-dim">
                      Tick the box above to get the community invite link.
                    </p>
                  )}
                </Card>

                {/* ----------------------------------------- paid tier */}
                <Card eyebrow="Official membership" title={member.label} Icon={BadgeCheck}>
                  <p>{member.detail}</p>

                  {member.isPaid ? (
                    <>
                      <p className="admin-dim">
                        Registered since{' '}
                        {membership?.paid_at
                          ? new Date(membership.paid_at).toLocaleDateString()
                          : new Date(membership.created_at).toLocaleDateString()}
                        {membership?.payment_reference ? ` · ref ${membership.payment_reference}` : ''}
                      </p>
                      <Link className="btn btn--outline-navy" to="/join">
                        View or update your details <ArrowRight size={16} />
                      </Link>
                    </>
                  ) : (
                    <Link className="btn btn--crimson" to="/join">
                      {member.key === 'part-paid'
                        ? 'Pay the balance'
                        : membership
                          ? 'Continue your registration'
                          : 'Register as a member'}{' '}
                      <ArrowRight size={16} />
                    </Link>
                  )}
                </Card>

                {/* ---------------------------------------- volunteering */}
                <Card
                  eyebrow="Members only"
                  title="Volunteer as an ambassador"
                  Icon={HandHeart}
                  locked={!member.isPaid && !volunteerRow}
                >
                  {member.isPaid || volunteerRow ? (
                    <>
                      <p>
                        {volunteerRow
                          ? 'Your ambassador profile is with the team. You can keep editing it while it is reviewed.'
                          : 'Ambassadors facilitate sessions, mentor members and help run the community. Tell us how you would like to help.'}
                      </p>
                      <Link className="btn btn--crimson" to="/profile/ambassador">
                        {volunteerRow ? 'Edit your ambassador profile' : 'Express interest in volunteering'}{' '}
                        <ArrowRight size={16} />
                      </Link>
                    </>
                  ) : (
                    <>
                      <p>
                        Volunteering is open to registered members. Complete your membership
                        registration and have your fee confirmed, then come back here.
                      </p>
                      <span className="btn btn--outline-navy is-disabled">
                        <Lock size={16} /> Requires paid membership
                      </span>
                    </>
                  )}
                </Card>

                {/* ------------------------------------------- account */}
                <Card eyebrow="Account" title="Your login" Icon={UserCircle}>
                  <p className="admin-dim">
                    Signed in as {user.email}. Your password can be changed from the{' '}
                    <Link to="/forgot-password">reset page</Link>.
                  </p>
                  <button
                    type="button"
                    className="btn btn--outline-navy"
                    onClick={async () => {
                      await signOut();
                      window.location.href = '/';
                    }}
                  >
                    <LogOut size={16} /> Sign out
                  </button>
                </Card>
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}
