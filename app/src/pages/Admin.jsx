import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  HandHeart,
  Mail,
  FileText,
  Check,
  X,
  Award,
  Loader2,
  Trash2,
  Pencil,
  Plus,
  Eye,
  EyeOff,
  ShieldAlert,
  ShieldCheck,
  Globe,
  Search,
  Ban,
  Upload,
  CalendarCheck,
  ArrowLeft,
  BadgeCheck,
  CreditCard,
  AlertTriangle,
  Save,
} from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import {
  getDashboardStats,
  getRecentActivity,
  listMembers,
  reviewMember,
  verifyMemberPayment,
  updateMember,
  setMemberVisibility,
  setMemberAmbassador,
  listVolunteers,
  reviewVolunteer,
  listMessages,
  markMessageHandled,
  listStaff,
  setRole,
  listEventRegistrations,
  listContent,
  saveContent,
  setPublished,
  deleteContent,
  uploadPublicMedia,
  reviewPhotoUrl,
  CONTENT,
  ROLES,
  STAFF_ROLES,
  slugify,
} from '../lib/admin.js';
import { publicMediaUrl, updateMyProfileName } from '../lib/api.js';
import { paymentState } from '../lib/membership.js';
import { membershipFee } from '../data/content.js';
import { optimiseImage, prettyBytes } from '../lib/optimise-image.js';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';

/* ------------------------------------------------------------- furniture */

const Spinner = () => (
  <div className="vol-loading" role="status" aria-live="polite">
    <Loader2 size={26} className="spin" />
    <span className="sr-only">Loading…</span>
  </div>
);

const Empty = ({ icon: Icon = Check, children }) => (
  <div className="placeholder">
    <Icon size={30} strokeWidth={1.5} />
    <p>{children}</p>
  </div>
);

const ErrorNote = ({ children }) =>
  children ? (
    <p className="auth-card__error" role="alert">
      {children}
    </p>
  ) : null;

/**
 * Destructive actions ask once, inline. A window.confirm() would block the
 * whole extension-driven page, and a silent delete is how content disappears
 * by accident.
 */
function ConfirmButton({ onConfirm, title, children, className = 'icon-btn icon-btn--bad' }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!armed) return undefined;
    const id = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(id);
  }, [armed]);

  if (busy) return <Loader2 size={16} className="spin" />;

  if (armed) {
    return (
      <span className="confirm">
        <button
          className="confirm__yes"
          onClick={async () => {
            setBusy(true);
            await onConfirm();
            setBusy(false);
            setArmed(false);
          }}
        >
          Delete
        </button>
        <button className="confirm__no" onClick={() => setArmed(false)}>
          Cancel
        </button>
      </span>
    );
  }

  return (
    <button className={className} title={title} onClick={() => setArmed(true)}>
      {children}
    </button>
  );
}

const StatusChip = ({ status }) => (
  <span
    className={`status-chip status-chip--${
      status === 'approved'
        ? 'ok'
        : status === 'rejected'
          ? 'bad'
          : status === 'suspended'
            ? 'bad'
            : 'wait'
    }`}
  >
    {status}
  </span>
);

const prettyDateTime = (v) => (v ? new Date(v).toLocaleString() : 'n/a');
const prettyDate = (v) => (v ? new Date(v).toLocaleDateString() : 'n/a');

/* --------------------------------------------------------------- overview */

function CountryBars({ countries }) {
  if (!countries?.length) {
    return <p className="admin-dim">No approved members or ambassadors yet.</p>;
  }
  const max = Math.max(...countries.map((c) => c.total));

  return (
    <ul className="bars">
      {countries.slice(0, 10).map((c) => (
        <li key={c.country}>
          <span className="bars__label">{c.country}</span>
          <span className="bars__track">
            <span className="bars__fill" style={{ width: `${(c.total / max) * 100}%` }} />
          </span>
          <span className="bars__value" title={`${c.members} members · ${c.volunteers} ambassadors`}>
            {c.total}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Overview() {
  const [stats, setStats] = useState(null);
  const [activity, setActivity] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      const [s, a] = await Promise.all([getDashboardStats(), getRecentActivity(15)]);
      if (!active) return;
      if (s.error) setError(s.error);
      else setStats(s.data);
      if (!a.error) setActivity(a.data ?? []);
    })();
    return () => {
      active = false;
    };
  }, []);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!stats) return <Spinner />;

  const cards = [
    { label: 'Registered members', value: stats.members.total },
    { label: 'Approved members', value: stats.members.approved },
    { label: 'Pending applications', value: stats.members.pending, tone: stats.members.pending ? 'warn' : null },
    { label: 'Pending ambassadors', value: stats.volunteers.pending, tone: stats.volunteers.pending ? 'warn' : null },
    { label: 'Ambassadors', value: stats.ambassadors.total },
    { label: 'Upcoming events', value: stats.events.upcoming },
    { label: 'Event registrations', value: stats.events.registrations },
    { label: 'Unread messages', value: stats.messages.pending, tone: stats.messages.pending ? 'warn' : null },
    { label: 'Mentors', value: stats.volunteers.mentors },
    { label: 'In public directory', value: stats.members.public + stats.volunteers.public },
    { label: 'New in last 30 days', value: stats.members.last_30d + stats.volunteers.last_30d },
    { label: 'Suspended', value: stats.members.suspended + stats.volunteers.suspended },
  ];

  const months = stats.applications_by_month ?? [];
  const peak = Math.max(1, ...months.map((m) => m.members + m.volunteers));

  return (
    <>
      <div className="stat-grid">
        {cards.map((c) => (
          <div className={`stat-card${c.tone ? ` stat-card--${c.tone}` : ''}`} key={c.label}>
            <b>{c.value}</b>
            <span>{c.label}</span>
          </div>
        ))}
      </div>

      <div className="admin-cols">
        <section className="admin-card">
          <h3>
            <Globe size={17} /> Where members are
          </h3>
          <CountryBars countries={stats.countries} />
        </section>

        <section className="admin-card">
          <h3>Applications per month</h3>
          <ul className="spark">
            {months.map((m) => (
              <li key={m.month} title={`${m.members} members · ${m.volunteers} ambassadors`}>
                <span
                  className="spark__bar"
                  style={{ height: `${((m.members + m.volunteers) / peak) * 100}%` }}
                />
                <span className="spark__label">{m.month.slice(5)}</span>
              </li>
            ))}
          </ul>
          <p className="admin-dim">Members and ambassadors combined, last six months.</p>
        </section>
      </div>

      <section className="admin-card">
        <h3>Recent activity</h3>
        {activity.length === 0 ? (
          <p className="admin-dim">Nothing yet.</p>
        ) : (
          <ul className="feed">
            {activity.map((a, i) => (
              <li key={`${a.kind}-${a.occurred_at}-${i}`}>
                <span className={`feed__kind feed__kind--${a.kind}`}>{a.kind}</span>
                <strong>{a.label}</strong>
                <span className="admin-dim">{a.detail}</span>
                <StatusChip status={a.status} />
                <time className="admin-dim">{prettyDateTime(a.occurred_at)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ----------------------------------------------------- application detail */

function PhotoReview({ path }) {
  const [url, setUrl] = useState(null);
  const [state, setState] = useState('loading');

  useEffect(() => {
    let active = true;
    if (!path) {
      setState('none');
      return undefined;
    }
    reviewPhotoUrl(path).then(({ data }) => {
      if (!active) return;
      setUrl(data);
      setState(data ? 'ready' : 'error');
    });
    return () => {
      active = false;
    };
  }, [path]);

  if (state === 'none') return <div className="review-photo review-photo--none">No photo</div>;
  if (state === 'loading') return <div className="review-photo review-photo--none">…</div>;
  if (state === 'error') return <div className="review-photo review-photo--none">Unavailable</div>;
  return <img className="review-photo" src={url} alt="Submitted by the applicant" />;
}

/** Full record, with the edit form for members. */
function ApplicationDetail({ row, kind, onClose, onChanged }) {
  const isVolunteer = kind === 'volunteers';
  const [form, setForm] = useState(row);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const set = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const act = async (fn, successText) => {
    setBusy(true);
    setError('');
    setNote('');
    const { error: err } = await fn();
    setBusy(false);
    if (err) setError(err);
    else {
      setNote(successText);
      onChanged();
    }
  };

  return (
    <div className="drawer" role="dialog" aria-label={`${row.full_name}: application`}>
      <header className="drawer__head">
        <button className="vol-back" onClick={onClose}>
          <ArrowLeft size={16} /> Back to list
        </button>
        <StatusChip status={row.status} />
      </header>

      <div className="drawer__grid">
        <aside>
          <PhotoReview path={row.photo_path} />
          <p className="admin-dim">
            {row.photo_path
              ? 'Only staff can see this until the profile is approved and the applicant has opted in.'
              : 'The applicant did not upload a photo.'}
          </p>

          <ul className="vol-profile__facts">
            <li>
              <strong>Applied</strong> <span>{prettyDate(row.created_at)}</span>
            </li>
            <li>
              <strong>Public</strong> <span>{row.consent_public ? 'Opted in' : 'No'}</span>
            </li>
            {row.reviewed_at && (
              <li>
                <strong>Reviewed</strong> <span>{prettyDate(row.reviewed_at)}</span>
              </li>
            )}
            {row.review_note && (
              <li>
                <strong>Note</strong> <span>{row.review_note}</span>
              </li>
            )}
          </ul>

          <div className="drawer__actions">
            {row.status !== 'approved' && (
              <button
                className="btn btn--crimson"
                disabled={busy}
                onClick={() =>
                  act(
                    () =>
                      isVolunteer
                        ? reviewVolunteer(row.id, 'approved')
                        : reviewMember(row.id, 'approved'),
                    'Approved.'
                  )
                }
              >
                <Check size={16} /> Approve
              </button>
            )}
            {row.status !== 'rejected' && (
              <button
                className="btn btn--outline-navy"
                disabled={busy}
                onClick={() =>
                  act(
                    () =>
                      isVolunteer
                        ? reviewVolunteer(row.id, 'rejected')
                        : reviewMember(row.id, 'rejected'),
                    'Rejected.'
                  )
                }
              >
                <X size={16} /> Reject
              </button>
            )}
            {row.status !== 'suspended' && (
              <button
                className="btn btn--outline-navy"
                disabled={busy}
                title="Removes them from the public directory, keeps the record"
                onClick={() =>
                  act(
                    () =>
                      isVolunteer
                        ? reviewVolunteer(row.id, 'suspended')
                        : reviewMember(row.id, 'suspended'),
                    'Suspended: removed from the public directory.'
                  )
                }
              >
                <Ban size={16} /> Suspend
              </button>
            )}
            {isVolunteer && (
              <button
                className="btn btn--outline-navy"
                disabled={busy}
                onClick={() =>
                  act(
                    () => reviewVolunteer(row.id, row.status, !row.is_mentor),
                    row.is_mentor ? 'Mentor standing removed.' : 'Now a mentor.'
                  )
                }
              >
                <Award size={16} /> {row.is_mentor ? 'Remove mentor' : 'Make mentor'}
              </button>
            )}
            {!isVolunteer && (
              <button
                className="btn btn--outline-navy"
                disabled={busy}
                title="Ambassador is a designation on this member. It is independent of their fee and of any volunteer profile."
                onClick={() =>
                  act(
                    () => setMemberAmbassador(row.id, !row.is_ambassador),
                    row.is_ambassador
                      ? 'Ambassador designation removed.'
                      : 'Ambassador designation granted.'
                  )
                }
              >
                <Globe size={16} />
                {row.is_ambassador ? 'Remove ambassador' : 'Make ambassador'}
              </button>
            )}
            {!isVolunteer && (
              <button
                className="btn btn--outline-navy"
                disabled={busy}
                onClick={() =>
                  act(
                    () => setMemberVisibility(row.id, !row.consent_public),
                    row.consent_public ? 'Hidden from the directory.' : 'Shown in the directory.'
                  )
                }
              >
                {row.consent_public ? <EyeOff size={16} /> : <Eye size={16} />}
                {row.consent_public ? 'Hide from directory' : 'Show in directory'}
              </button>
            )}
            <a className="btn btn--outline-navy" href={`mailto:${row.email}`}>
              <Mail size={16} /> Email applicant
            </a>
          </div>
        </aside>

        <div>
          {isVolunteer ? (
            <>
              <h3 className="vol-profile__h">{row.full_name}</h3>
              <ul className="vol-profile__facts">
                <li><strong>Email</strong> <span>{row.email}</span></li>
                <li><strong>Country</strong> <span>{row.country}</span></li>
                <li><strong>Occupation</strong> <span>{row.occupation || 'n/a'}</span></li>
                <li><strong>Institution</strong> <span>{row.institution || 'n/a'}</span></li>
                <li><strong>Field</strong> <span>{row.field_of_study || 'n/a'}</span></li>
                <li><strong>Availability</strong> <span>{row.availability || 'n/a'}</span></li>
                <li><strong>Skills</strong> <span>{(row.skills ?? []).join(', ') || 'n/a'}</span></li>
                <li><strong>Interests</strong> <span>{(row.interests ?? []).join(', ') || 'n/a'}</span></li>
              </ul>
              {row.bio && (<><h4>About</h4><p>{row.bio}</p></>)}
              {row.motivation && (<><h4>Motivation</h4><p>{row.motivation}</p></>)}
              {Object.keys(row.links ?? {}).length > 0 && (
                <>
                  <h4>Links</h4>
                  <ul className="vol-profile__facts">
                    {Object.entries(row.links).map(([k, v]) => (
                      <li key={k}>
                        <strong>{k}</strong>{' '}
                        <a href={v} target="_blank" rel="noreferrer noopener">{v}</a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <p className="admin-dim">
                Ambassadors maintain their own profile, so these fields are edited by the
                ambassador rather than here.
              </p>
            </>
          ) : (
            <form
              className="profile-form admin-form"
              onSubmit={(e) => {
                e.preventDefault();
                act(() => updateMember(row.id, form), 'Saved.');
              }}
            >
              <h3 className="vol-profile__h">Edit member</h3>
              <div className="profile-grid">
                <label>Full name<input required value={form.full_name ?? ''} onChange={set('full_name')} /></label>
                <label>Email<input type="email" required value={form.email ?? ''} onChange={set('email')} /></label>
                <label>Country<input value={form.country ?? ''} onChange={set('country')} /></label>
                <label>Phone<input value={form.phone ?? ''} onChange={set('phone')} /></label>
                <label>Institution<input value={form.institution ?? ''} onChange={set('institution')} /></label>
                <label>Field of study<input value={form.field_of_study ?? ''} onChange={set('field_of_study')} /></label>
                <label className="admin-span">
                  Bio
                  <textarea rows={4} value={form.bio ?? ''} onChange={set('bio')} />
                </label>
              </div>
              <div className="profile-actions">
                <button className="btn btn--crimson" type="submit" disabled={busy}>
                  {busy ? <Loader2 size={16} className="spin" /> : <Check size={16} />} Save changes
                </button>
              </div>
            </form>
          )}

          {!isVolunteer && <PaymentReview row={row} busy={busy} act={act} />}

          <ErrorNote>{error}</ErrorNote>
          {note && <p className="auth-card__notice" role="status">{note}</p>}
        </div>
      </div>
    </div>
  );
}

/**
 * A member's fee, in the drawer.
 *
 * Kept visually separate from the approve/reject row above it because the two
 * decisions are different: approving a membership is about the person,
 * confirming a payment is about money arriving. Confirming the fee also
 * approves the membership, which is what the button says.
 *
 * With instalments there are two ways to confirm, and they are not the same
 * decision either: "fee fully paid" makes somebody a member, "instalment
 * only" records the money and leaves them part paid with the balance still
 * to come. The balance below is worked out from membershipFee, which is the
 * one place the amount is written down.
 */
function PaymentReview({ row, busy, act }) {
  const [note, setNote] = useState('');
  const pay = paymentState(row);
  const declared = row.payment_status !== 'unpaid';

  const paidTotal = Number(row.payment_paid_total ?? 0) || 0;
  const declaredAmount = Number(row.payment_amount ?? 0) || 0;
  // What the total becomes if this declaration is confirmed, and whether
  // that still leaves something owing. Used only to pick the sensible
  // default for the team; they can always override it with either button.
  const wouldTotal = row.payment_status === 'submitted'
    ? paidTotal + declaredAmount
    : paidTotal;
  const wouldSettle = wouldTotal >= membershipFee.amount;
  const log = Array.isArray(row.payment_instalments) ? row.payment_instalments : [];

  return (
    <div className="pay-review">
      <h4 className="vol-profile__h">
        <CreditCard size={17} /> Registration fee
      </h4>

      <div className="status-row">
        <span className={`status-chip status-chip--${pay.tone}`}>{pay.label}</span>
        {!row.has_account && (
          <span className="status-chip status-chip--wait">No account linked</span>
        )}
      </div>

      {declared ? (
        <ul className="vol-profile__facts">
          <li><strong>Method</strong> <span>{row.payment_method || 'n/a'}</span></li>
          <li><strong>Reference</strong> <span>{row.payment_reference || 'n/a'}</span></li>
          <li>
            <strong>Amount</strong>{' '}
            <span>
              {row.payment_amount != null
                ? `${row.payment_amount} ${row.payment_currency ?? ''}`.trim()
                : 'n/a'}
            </span>
          </li>
          {row.payment_submitted_at && (
            <li><strong>Declared</strong> <span>{prettyDate(row.payment_submitted_at)}</span></li>
          )}
          {row.paid_at && (
            <li><strong>Confirmed</strong> <span>{prettyDate(row.paid_at)}</span></li>
          )}
          <li>
            <strong>Confirmed so far</strong>{' '}
            <span>
              {paidTotal.toLocaleString('en-US')} of{' '}
              {membershipFee.amount.toLocaleString('en-US')} {membershipFee.currency}
            </span>
          </li>
          {row.payment_note && (
            <li><strong>Note</strong> <span>{row.payment_note}</span></li>
          )}
        </ul>
      ) : (
        <p className="admin-dim">
          This member has not declared a payment yet, so there is nothing to check.
        </p>
      )}

      {log.length > 0 && (
        <>
          <p className="admin-dim">Instalments confirmed</p>
          <ul className="vol-profile__facts">
            {log.map((entry, i) => (
              <li key={`${entry.reference ?? 'ref'}-${i}`}>
                <strong>
                  {Number(entry.amount ?? 0).toLocaleString('en-US')} {entry.currency ?? ''}
                </strong>{' '}
                <span>
                  {entry.method ?? 'n/a'} · {entry.reference ?? 'n/a'}
                  {entry.confirmed_at ? ` · ${prettyDate(entry.confirmed_at)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {row.payment_proof_path && <PhotoReview path={row.payment_proof_path} />}

      {declared && (
        <>
          <label className="admin-span">
            Note to the member (optional)
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. reference did not match any payment on that date"
            />
          </label>

          <div className="drawer__actions">
            {row.payment_status !== 'verified' && (
              <button
                className={wouldSettle ? 'btn btn--crimson' : 'btn btn--outline-navy'}
                disabled={busy}
                title="Confirms the fee in full and approves the membership"
                onClick={() =>
                  act(
                    () => verifyMemberPayment(row.id, true, note || null, true),
                    'Payment confirmed. They are now a registered member.'
                  )
                }
              >
                <BadgeCheck size={16} /> Confirm, fee paid in full
              </button>
            )}

            {/* Only offered while the fee is genuinely unsettled. Confirming
                an instalment on a row that already covers the fee would
                leave a paid-up member stuck at "part paid". */}
            {membershipFee.instalments?.allowed
              && row.payment_status === 'submitted'
              && !wouldSettle && (
              <button
                className="btn btn--crimson"
                disabled={busy}
                title="Records this instalment and leaves the balance to come. Not membership yet."
                onClick={() =>
                  act(
                    () => verifyMemberPayment(row.id, true, note || null, false),
                    'Instalment confirmed. They can now pay the balance.'
                  )
                }
              >
                <BadgeCheck size={16} /> Confirm instalment only
              </button>
            )}
            {row.payment_status !== 'rejected' && (
              <button
                className="btn btn--outline-navy"
                disabled={busy}
                title="Sends them back to the payment step so they can correct the reference"
                onClick={() =>
                  act(
                    () => verifyMemberPayment(row.id, false, note || null),
                    'Payment rejected. They can submit a new reference.'
                  )
                }
              >
                <X size={16} /> Can’t match this payment
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* --------------------------------------------------------- applications */

function Applications({ kind }) {
  const isVolunteer = kind === 'volunteers';
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('pending');
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [mentorsOnly, setMentorsOnly] = useState(false);
  const [awaitingPayment, setAwaitingPayment] = useState(false);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    setState('loading');
    const fn = isVolunteer ? listVolunteers : listMembers;
    const { data, error: err } = await fn(status === 'all' ? null : status);
    if (err) {
      setError(err);
      setState('error');
      return;
    }
    setRows(data ?? []);
    setState('ready');
  }, [status, isVolunteer]);

  useEffect(() => {
    load();
  }, [load]);

  // Keep the open record in step with a reload, so an approval updates the
  // drawer rather than leaving a stale status on screen.
  useEffect(() => {
    if (open) setOpen(rows.find((r) => r.id === open.id) ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const countries = useMemo(
    () => [...new Set(rows.map((r) => r.country).filter(Boolean))].sort(),
    [rows]
  );

  // Filtering is client side on purpose: these lists are a review queue of
  // tens, not the public directory, and the whole set is already loaded.
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (country && r.country !== country) return false;
      if (mentorsOnly && !r.is_mentor) return false;
      if (awaitingPayment && r.payment_status !== 'submitted') return false;
      if (!q) return true;
      return [r.full_name, r.email, r.country, r.institution, r.occupation, r.field_of_study]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [rows, search, country, mentorsOnly, awaitingPayment]);

  if (open) {
    return <ApplicationDetail row={open} kind={kind} onClose={() => setOpen(null)} onChanged={load} />;
  }

  return (
    <>
      <div className="admin-filters">
        {['pending', 'approved', 'rejected', 'suspended', 'all'].map((f) => (
          <button key={f} className={`vol-chip${status === f ? ' is-on' : ''}`} onClick={() => setStatus(f)}>
            {f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      <div className="admin-filters">
        <label className="admin-search">
          <Search size={16} />
          <input
            type="search"
            placeholder={`Search ${kind === 'volunteers' ? 'ambassadors' : kind} by name, email, country…`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country">
          <option value="">All countries</option>
          {countries.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        {isVolunteer && (
          <button
            className={`vol-chip${mentorsOnly ? ' is-on' : ''}`}
            onClick={() => setMentorsOnly((v) => !v)}
          >
            <Award size={14} /> Mentors only
          </button>
        )}
        {/* The queue that actually needs a human: fees declared and not yet
            checked. admin_list_members already sorts these to the top. */}
        {!isVolunteer && (
          <button
            className={`vol-chip${awaitingPayment ? ' is-on' : ''}`}
            onClick={() => setAwaitingPayment((v) => !v)}
          >
            <CreditCard size={14} /> Awaiting payment check
          </button>
        )}
      </div>

      <ErrorNote>{error}</ErrorNote>
      {state === 'loading' && <Spinner />}

      {state === 'ready' && shown.length === 0 && (
        <Empty icon={Users}>
          {rows.length === 0
            ? `No ${status === 'all' ? '' : status} ${kind === 'volunteers' ? 'ambassadors' : kind}.`
            : 'No records match those filters.'}
        </Empty>
      )}

      {state === 'ready' && shown.length > 0 && (
        <>
          <p className="admin-dim">
            {shown.length} of {rows.length} shown
          </p>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Country</th>
                  <th>{isVolunteer ? 'Occupation' : 'Field'}</th>
                  {!isVolunteer && <th>Fee</th>}
                  <th>Public</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.full_name}</strong>
                      {isVolunteer && r.is_mentor && (
                        <span className="vol-badge admin-badge"><Award size={12} /> Mentor</span>
                      )}
                    </td>
                    <td className="admin-dim">{r.email}</td>
                    <td>{r.country}</td>
                    <td className="admin-dim">
                      {isVolunteer ? r.occupation || 'n/a' : r.field_of_study || 'n/a'}
                    </td>
                    {!isVolunteer && (
                      <td>
                        <span className={`status-chip status-chip--${paymentState(r).tone}`}>
                          {paymentState(r).label}
                        </span>
                      </td>
                    )}
                    <td>{r.consent_public ? 'Yes' : 'No'}</td>
                    <td><StatusChip status={r.status} /></td>
                    <td className="admin-actions">
                      <button className="btn btn--outline-navy admin-new" onClick={() => setOpen(r)}>
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

/* --------------------------------------------------------------- messages */

function Messages() {
  const [rows, setRows] = useState([]);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setState('loading');
    const { data, error: err } = await listMessages(null);
    if (err) {
      setError(err);
      setState('error');
      return;
    }
    setRows(data ?? []);
    setState('ready');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (state === 'loading') return <Spinner />;
  if (rows.length === 0) return <Empty icon={Mail}>No contact messages yet.</Empty>;

  return (
    <div className="msg-list">
      {rows.map((m) => (
        <article className={`msg${m.handled ? ' is-handled' : ''}`} key={m.id}>
          <header>
            <div>
              <strong>{m.name}</strong> <span className="admin-dim">{m.email}</span>
              {m.subject && <span className="msg__subject">{m.subject}</span>}
            </div>
            <div className="admin-actions">
              <a
                className="icon-btn"
                title="Reply by email"
                href={`mailto:${m.email}?subject=${encodeURIComponent(
                  `Re: ${m.subject || 'Your message to African Youth Nexus'}`
                )}`}
              >
                <Mail size={16} />
              </a>
              <button
                className={`icon-btn${m.handled ? ' is-on' : ''}`}
                title={m.handled ? 'Mark unread' : 'Mark handled'}
                onClick={async () => {
                  await markMessageHandled(m.id, !m.handled);
                  load();
                }}
              >
                <Check size={16} />
              </button>
            </div>
          </header>
          <p>{m.message}</p>
          <footer className="admin-dim">
            {m.country ? `${m.country} · ` : ''}
            {prettyDateTime(m.created_at)}
          </footer>
        </article>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- content */

function ImageField({ value, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const url = publicMediaUrl(value);

  const onPick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setNote('');
    if (!file.type.startsWith('image/')) {
      setError('That file is not an image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Images must be 10 MB or smaller.');
      return;
    }

    // Resized and re-encoded here so nobody has to remember to do it: a photo
    // straight off a phone is several megabytes, and every visitor would
    // download all of it to see a card a few hundred pixels wide.
    setBusy(true);
    const shrunk = await optimiseImage(file);
    const { data, error: err } = await uploadPublicMedia(shrunk.file);
    setBusy(false);

    if (err) {
      setError(err);
      return;
    }
    if (shrunk.changed) {
      setNote(`Optimised ${prettyBytes(shrunk.before)} to ${prettyBytes(shrunk.after)} before upload.`);
    }
    onChange(data.path);
    // Let the same file be picked again after a Remove.
    e.target.value = '';
  };

  return (
    <div className="admin-span">
      <span className="form-label">Image</span>
      {url && <img className="photo-pick__preview" src={url} alt="" />}
      <div className="photo-pick">
        <label className="photo-pick__drop">
          {busy ? <Loader2 size={18} className="spin" /> : <Upload size={18} />}
          <span>{busy ? 'Uploading…' : url ? 'Replace image' : 'Upload an image'}</span>
          <input type="file" accept="image/*" hidden onChange={onPick} disabled={busy} />
        </label>
        {url && (
          <button className="btn btn--outline-navy" type="button" onClick={() => onChange(null)}>
            <X size={16} /> Remove
          </button>
        )}
      </div>
      {note && <p className="form-hint">{note}</p>}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

function ContentManager({ kinds }) {
  const [kind, setKind] = useState(kinds[0]);
  const [rows, setRows] = useState([]);
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');

  const cfg = CONTENT[kind];

  const load = useCallback(async () => {
    setState('loading');
    setDraft(null);
    const { data, error: err } = await listContent(kind);
    if (err) {
      setError(err);
      setState('error');
      return;
    }
    setRows(data ?? []);
    setState('ready');
  }, [kind]);

  useEffect(() => {
    load();
  }, [load]);

  const isPublished = (r) => r[cfg.publishField] === cfg.publishOn;

  const onSave = async (e) => {
    e.preventDefault();
    setError('');
    const { error: err } = await saveContent(kind, draft);
    if (err) setError(err);
    else load();
  };

  const setField = (key, value) =>
    setDraft((d) => {
      const next = { ...d, [key]: value };
      // Fill the slug from the title until someone edits it by hand, so a new
      // record does not fail on a required field nobody thought about.
      const slugField = cfg.fields.find((f) => f.slugFrom === key);
      if (slugField && (!d[slugField.key] || d[slugField.key] === slugify(d[key] ?? ''))) {
        next[slugField.key] = slugify(value);
      }
      return next;
    });

  return (
    <>
      <div className="admin-filters">
        {kinds.map((k) => (
          <button key={k} className={`vol-chip${kind === k ? ' is-on' : ''}`} onClick={() => setKind(k)}>
            {CONTENT[k].label}
          </button>
        ))}
        <button className="btn btn--crimson admin-new" onClick={() => setDraft({ id: null })}>
          <Plus size={16} /> New
        </button>
      </div>

      <ErrorNote>{error}</ErrorNote>

      {draft && (
        <form className="profile-form admin-form" onSubmit={onSave}>
          <h3 className="vol-profile__h">
            {draft.id == null ? `New ${cfg.label.replace(/s$/, '').toLowerCase()}` : 'Edit'}
          </h3>
          <div className="profile-grid">
            {cfg.fields.map((f) =>
              f.type === 'textarea' ? (
                <label key={f.key} className="admin-span">
                  {f.label}
                  <textarea
                    rows={f.rows ?? 3}
                    required={f.required}
                    value={draft[f.key] ?? ''}
                    onChange={(e) => setField(f.key, e.target.value)}
                  />
                </label>
              ) : (
                <label key={f.key}>
                  {f.label}
                  <input
                    type={f.type ?? 'text'}
                    required={f.required}
                    value={
                      f.type === 'datetime-local' && draft[f.key]
                        ? String(draft[f.key]).slice(0, 16)
                        : (draft[f.key] ?? '')
                    }
                    onChange={(e) => setField(f.key, e.target.value)}
                  />
                </label>
              )
            )}
            {cfg.imageField && (
              <ImageField
                value={draft[cfg.imageField]}
                onChange={(path) => setDraft((d) => ({ ...d, [cfg.imageField]: path }))}
              />
            )}
          </div>
          <div className="profile-actions">
            <button className="btn btn--crimson" type="submit">Save</button>
            <button className="btn btn--outline-navy" type="button" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
          {draft.id == null && (
            <p className="admin-dim">New items are created unpublished. Publish them from the list.</p>
          )}
        </form>
      )}

      {state === 'loading' && <Spinner />}

      {state === 'ready' && rows.length === 0 && (
        <Empty icon={FileText}>No {cfg.label.toLowerCase()} yet.</Empty>
      )}

      {state === 'ready' && rows.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{cfg.fields[0].label}</th>
                <th>{cfg.fields[1]?.label}</th>
                <th>Published</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r[cfg.fields[0].key]}</strong></td>
                  <td className="admin-dim">{r[cfg.fields[1]?.key] ?? 'n/a'}</td>
                  <td>
                    <span className={`status-chip status-chip--${isPublished(r) ? 'ok' : 'wait'}`}>
                      {isPublished(r) ? 'Live' : 'Draft'}
                    </span>
                  </td>
                  <td className="admin-actions">
                    <button
                      className="icon-btn"
                      title={isPublished(r) ? 'Unpublish' : 'Publish'}
                      onClick={async () => {
                        await setPublished(kind, r.id, !isPublished(r));
                        load();
                      }}
                    >
                      {isPublished(r) ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                    <button className="icon-btn" title="Edit" onClick={() => setDraft(r)}>
                      <Pencil size={16} />
                    </button>
                    <ConfirmButton
                      title="Delete"
                      onConfirm={async () => {
                        await deleteContent(kind, r.id);
                        load();
                      }}
                    >
                      <Trash2 size={16} />
                    </ConfirmButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ---------------------------------------------------------- registrations */

function Registrations() {
  const [rows, setRows] = useState([]);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    listEventRegistrations(null).then(({ data, error: err }) => {
      if (err) {
        setError(err);
        setState('error');
        return;
      }
      setRows(data ?? []);
      setState('ready');
    });
  }, []);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (state === 'loading') return <Spinner />;
  if (rows.length === 0) {
    return <Empty icon={CalendarCheck}>Nobody has registered for an event yet.</Empty>;
  }

  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr><th>Event</th><th>Name</th><th>Email</th><th>Registered</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><strong>{r.event_title}</strong></td>
              <td>{r.full_name ?? 'n/a'}</td>
              <td className="admin-dim">{r.email ?? 'n/a'}</td>
              <td className="admin-dim">{prettyDateTime(r.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ staff */

function Staff() {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setState('loading');
    const { data, error: err } = await listStaff();
    if (err) {
      setError(err);
      setState('error');
      return;
    }
    setRows(data ?? []);
    setState('ready');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const change = async (id, role) => {
    setBusyId(id);
    setError('');
    const { error: err } = await setRole(id, role);
    setBusyId(null);
    if (err) setError(err);
    else load();
  };

  if (state === 'loading') return <Spinner />;

  return (
    <>
      <div className="admin-card">
        <h3><ShieldCheck size={17} /> What each role can do</h3>
        <ul className="role-key">
          {ROLES.filter((r) => STAFF_ROLES.includes(r.id)).map((r) => (
            <li key={r.id}>
              <strong>{r.label}</strong>
              <span className="admin-dim">{r.blurb}</span>
            </li>
          ))}
        </ul>
        <p className="admin-dim">
          Only a super admin can assign these, and nobody can change their own role, including
          a super admin. The database enforces both; this page just shows them.
        </p>
      </div>

      <ErrorNote>{error}</ErrorNote>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr><th>Name</th><th>Email</th><th>Last signed in</th><th>Role</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const self = r.id === user?.id;
              return (
                <tr key={r.id}>
                  <td><strong>{r.full_name || 'n/a'}</strong>{self && <span className="admin-badge">you</span>}</td>
                  <td className="admin-dim">{r.email}</td>
                  <td className="admin-dim">{prettyDate(r.last_sign_in_at)}</td>
                  <td>
                    {busyId === r.id ? (
                      <Loader2 size={16} className="spin" />
                    ) : (
                      <select
                        value={r.role}
                        disabled={self}
                        title={self ? 'You cannot change your own role' : 'Change role'}
                        onChange={(e) => change(r.id, e.target.value)}
                      >
                        {ROLES.map((o) => (
                          <option key={o.id} value={o.id}>{o.label}</option>
                        ))}
                      </select>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ shell */

/* ---------------------------------------------------------- your account */

/**
 * The signed-in administrator, above the tabs.
 *
 * Only the display name is editable. The email belongs to the auth record
 * and changing it is a verification flow of its own; the role is read-only
 * because nobody may change their own; profiles_guard_role refuses it in
 * the database, so offering the control here would only produce an error.
 */
function AccountCard() {
  const { user, profile, role, refreshProfile } = useAuth();
  const saved = profile?.full_name ?? '';
  const [name, setName] = useState(saved);
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');

  // The context reloads the profile after a save; follow it back.
  useEffect(() => { setName(saved); }, [saved]);

  const roleLabel = ROLES.find((r) => r.id === role)?.label ?? role;
  const initials = (saved || user?.email || '?')
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  const trimmed = name.trim();
  const dirty = trimmed !== '' && trimmed !== saved;

  const onSave = async (e) => {
    e.preventDefault();
    setError('');
    setState('saving');

    const { error: err } = await updateMyProfileName(trimmed);
    if (err) {
      setError(err);
      setState('idle');
      return;
    }

    refreshProfile();
    setState('saved');
  };

  return (
    <section className="admin-account" aria-label="Your account">
      <span className="admin-account__avatar" aria-hidden="true">{initials}</span>

      <form className="admin-account__main" onSubmit={onSave}>
        <label className="admin-account__label" htmlFor="account-name">Display name</label>
        <div className="admin-account__row">
          <input
            id="account-name"
            className="admin-account__input"
            value={name}
            onChange={(e) => { setName(e.target.value); setState('idle'); }}
            placeholder="Your name"
            autoComplete="name"
          />
          <button className="btn btn--navy" type="submit" disabled={!dirty || state === 'saving'}>
            {state === 'saving' ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
            Save
          </button>
        </div>
        {state === 'saved' && <p className="admin-account__ok">Saved.</p>}
        <ErrorNote>{error}</ErrorNote>
      </form>

      <dl className="admin-account__meta">
        <div>
          <dt>Email</dt>
          <dd>{user?.email}</dd>
        </div>
        <div>
          <dt>Role</dt>
          <dd>
            <span className="status-chip status-chip--ok">
              <ShieldCheck size={14} /> {roleLabel}
            </span>
          </dd>
        </div>
      </dl>
    </section>
  );
}

export default function Admin() {
  useSeo(pageMeta('/admin'));

  const { user, isStaff, isSuperAdmin, canManageMembers, canManageContent, loading } = useAuth();

  // Tabs are filtered by role so a manager is not shown sections that would
  // only return "access required". The database is what actually refuses.
  const tabs = useMemo(() => {
    const t = [{ id: 'overview', label: 'Overview', Icon: LayoutDashboard }];
    if (canManageMembers) {
      t.push({ id: 'members', label: 'Members', Icon: Users });
      t.push({ id: 'volunteers', label: 'Ambassadors', Icon: HandHeart });
      t.push({ id: 'messages', label: 'Messages', Icon: Mail });
    }
    if (canManageContent) {
      t.push({ id: 'people', label: 'Team & ambassadors', Icon: Globe });
      t.push({ id: 'content', label: 'Content', Icon: FileText });
    }
    t.push({ id: 'registrations', label: 'Registrations', Icon: CalendarCheck });
    if (isSuperAdmin) t.push({ id: 'staff', label: 'Staff & roles', Icon: ShieldCheck });
    return t;
  }, [canManageMembers, canManageContent, isSuperAdmin]);

  const [tab, setTab] = useState('overview');
  useEffect(() => {
    if (!tabs.some((t) => t.id === tab)) setTab('overview');
  }, [tabs, tab]);

  if (loading) {
    return (
      <section className="section">
        <div className="container"><Spinner /></div>
      </section>
    );
  }

  if (!user) return <Navigate to="/signin" replace state={{ from: '/admin' }} />;

  // The database refuses every admin RPC regardless; this is so a non-staff
  // account sees an explanation instead of a wall of permission errors.
  if (!isStaff) {
    return (
      <section className="section">
        <div className="container">
          <Empty icon={ShieldAlert}>
            This area is for administrators. Your account doesn’t have that role.
          </Empty>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="page-head">
        <div className="container">
          <p className="eyebrow">Administration</p>
          <h1 className="h2">Dashboard</h1>
          <p>You see the sections your role covers.</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <AccountCard />

          <nav className="admin-tabs" aria-label="Admin sections">
            {tabs.map(({ id, label, Icon }) => (
              <button
                key={id}
                className={`admin-tab${tab === id ? ' is-on' : ''}`}
                aria-current={tab === id}
                onClick={() => setTab(id)}
              >
                <Icon size={17} /> {label}
              </button>
            ))}
          </nav>

          <div className="admin-panel">
            {tab === 'overview' && <Overview />}
            {tab === 'members' && <Applications kind="members" />}
            {tab === 'volunteers' && <Applications kind="volunteers" />}
            {tab === 'messages' && <Messages />}
            {tab === 'people' && <ContentManager kinds={['leadership', 'ambassadors']} />}
            {tab === 'content' && <ContentManager kinds={['events', 'posts', 'testimonials']} />}
            {tab === 'registrations' && <Registrations />}
            {tab === 'staff' && <Staff />}
          </div>
        </div>
      </section>
    </>
  );
}
