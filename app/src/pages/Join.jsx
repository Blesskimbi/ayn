import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CreditCard,
  Loader2,
  Lock,
  Save,
  Upload,
} from 'lucide-react';
import {
  getMyMembership,
  saveMyMembership,
  submitMembershipPayment,
  uploadApplicantPhoto,
} from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { membershipState } from '../lib/membership.js';
import { membership, membershipFee, site } from '../data/content.js';
import { AvatarPicker } from '../components/AvatarPicker.jsx';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';

/**
 * Official, paid AYN membership.
 *
 * This page used to take a free application from signed-out visitors. It no
 * longer does: official membership carries a registration fee and has to
 * attach to an account the member can come back to, so the anonymous insert
 * policy was removed in 20261218120000 and registration goes through
 * save_my_membership(), keyed on auth.uid().
 *
 * The free path this page used to serve is /signup, which still costs
 * nothing and still gets the WhatsApp community.
 *
 * Signed-out visitors are not bounced to sign-in. The route is prerendered
 * and indexable, so they get the real explanation of what membership is,
 * what it costs, and the two links out. Bouncing would serve a crawler a
 * redirect and a visitor a dead end.
 *
 * Two steps, because they are genuinely sequential: your details, then your
 * payment. Nothing here can mark a payment as received; that is the
 * membership team's call, through admin_verify_member_payment().
 */

const EMPTY = {
  fullName: '',
  email: '',
  country: '',
  phone: '',
  institution: '',
  fieldOfStudy: '',
  bio: '',
  interests: '',
  consentPublic: false,
};

/** The fee, the channels, and an honest notice while they are placeholders. */
function FeePanel() {
  return (
    <div className="fee-panel">
      <div className="fee-panel__amount">
        <span className="fee-panel__label">Registration fee</span>
        <strong>{membershipFee.display}</strong>
      </div>
      <p>{membershipFee.blurb}</p>

      {membershipFee.ready ? (
        <ul className="fee-panel__channels">
          {membershipFee.channels.map((c) => (
            <li key={c.id}>
              <strong>{c.label}</strong>
              <span>{c.detail}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="auth-card__notice">
          AYN is finalising the payment details for this fee. Email{' '}
          <a href={`mailto:${site.email}`}>{site.email}</a> and the membership team will tell you
          exactly how to pay. You can still save your details below.
        </p>
      )}
    </div>
  );
}

/** What a signed-out visitor sees: the offer, and the two ways in. */
function PublicIntro() {
  return (
    <section className="section">
      <div className="container profile-wrap">
        <div className="involve">
          <p className="eyebrow">{membership.eyebrow}</p>
          <h2 className="h2">{membership.title}</h2>
          <p>{membership.body}</p>

          <ul className="involve__list">
            {membership.points.map((pt) => (
              <li key={pt}>
                <Check size={17} strokeWidth={2.5} /> {pt}
              </li>
            ))}
          </ul>

          <FeePanel />

          <p>
            Membership is attached to an AYN account, so you can come back and see where your
            payment stands. Creating that account is free.
          </p>

          <div className="profile-actions">
            <Link className="btn btn--crimson" to="/signup">
              Create a free account <ArrowRight size={16} />
            </Link>
            <Link className="btn btn--outline-navy" to="/signin" state={{ from: '/join' }}>
              I already have an account
            </Link>
          </div>

          <p className="involve__note">{membership.note}</p>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- step two */

function PaymentStep({ row, onDone }) {
  const [method, setMethod] = useState(membershipFee.channels[0]?.label ?? '');
  const [reference, setReference] = useState('');
  const [proof, setProof] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);

    // Upload first: a storage failure then leaves no half-declared payment,
    // and the member can simply press the button again.
    let proofPath = null;
    if (proof) {
      const { data, error: upErr } = await uploadApplicantPhoto(proof);
      if (upErr) {
        setBusy(false);
        setError(`We couldn’t upload that receipt: ${upErr}`);
        return;
      }
      proofPath = data.path;
    }

    const { error: err } = await submitMembershipPayment({
      method,
      reference,
      amount: membershipFee.amount,
      currency: membershipFee.currency,
      proofPath,
    });

    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    onDone();
  };

  return (
    <form className="profile-form" onSubmit={onSubmit}>
      <h3 className="vol-profile__h">Step 2: your payment</h3>

      <FeePanel />

      <p className="admin-dim">
        Pay through one of the channels above, then tell us the transaction reference. Someone on
        the membership team matches it against the account and confirms your membership. This page
        never takes a card number, and AYN will never ask you for one by message.
      </p>

      {row?.payment_status === 'rejected' && row?.payment_note && (
        <p className="auth-card__error">Last time: {row.payment_note}</p>
      )}

      <div className="profile-grid">
        <label>
          How did you pay? *
          <select value={method} onChange={(e) => setMethod(e.target.value)} required>
            {membershipFee.channels.map((c) => (
              <option key={c.id} value={c.label}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Transaction reference *
          <input
            type="text"
            required
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. MP260218.1432.A54321"
          />
          <small>The reference from your payment confirmation message.</small>
        </label>

        <label className="admin-span">
          Receipt screenshot (optional)
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setProof(e.target.files?.[0] ?? null)}
          />
          <small>
            JPEG, PNG or WebP, up to 5 MB. Only the membership team can see it.
            {proof ? ` Selected: ${proof.name}` : ''}
          </small>
        </label>
      </div>

      {error && (
        <p className="auth-card__error" role="alert">
          {error}
        </p>
      )}

      <div className="profile-actions">
        <button className="btn btn--crimson" type="submit" disabled={busy}>
          {busy ? <Loader2 size={18} className="spin" /> : <Upload size={18} />}
          {busy ? 'Submitting…' : 'Submit payment for checking'}
        </button>
      </div>
    </form>
  );
}

/* -------------------------------------------------------------- step one */

export default function Join() {
  useSeo(pageMeta('/join'));

  const { user, profile, loading: authLoading, configured } = useAuth();

  const [row, setRow] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [photo, setPhoto] = useState(null);
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user) {
      setState('ready');
      return;
    }

    getMyMembership().then(({ data, error: err }) => {
      if (err) setError(err);
      if (data) {
        setRow(data);
        setForm({
          fullName: data.full_name ?? '',
          email: data.email ?? user.email ?? '',
          country: data.country ?? '',
          phone: data.phone ?? '',
          institution: data.institution ?? '',
          fieldOfStudy: data.field_of_study ?? '',
          bio: data.bio ?? '',
          interests: (data.interests ?? []).join(', '),
          consentPublic: Boolean(data.consent_public),
        });
      } else {
        setForm((f) => ({
          ...f,
          fullName: profile?.full_name ?? '',
          email: profile?.email ?? user.email ?? '',
        }));
      }
      setState('ready');
    });
  }, [user, profile?.full_name, profile?.email]);

  const reload = async () => {
    const { data } = await getMyMembership();
    setRow(data ?? null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const head = (
    <section className="page-head">
      <div className="container">
        <p className="eyebrow">{membership.eyebrow}</p>
        <h1 className="h2">{membership.title}</h1>
        <p>{membership.body}</p>
      </div>
    </section>
  );

  // Signed out: the offer, not a redirect. See the note at the top.
  //
  // Deliberately NOT gated on authLoading. This route is prerendered, and
  // renderToString cannot wait on an effect, so gating it shipped a spinner
  // as the page's entire indexable body. The signed-out view is what the
  // prerendered HTML holds anyway, so rendering it while the session resolves
  // is also what makes the first paint match the HTML the visitor was served.
  if (!user) {
    return (
      <>
        {head}
        <PublicIntro />
      </>
    );
  }

  // Signed in, membership still loading.
  if (authLoading || state === 'loading') {
    return (
      <>
        {head}
        <section className="section">
          <div className="container vol-loading">
            <Loader2 size={26} className="spin" />
          </div>
        </section>
      </>
    );
  }

  const status = membershipState(row);

  const set = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);

    let photoPath = row?.photo_path ?? null;
    if (photo) {
      const { data, error: upErr } = await uploadApplicantPhoto(photo);
      if (upErr) {
        setBusy(false);
        setError(`We couldn’t upload that photo: ${upErr}`);
        return;
      }
      photoPath = data.path;
    }

    const { error: err } = await saveMyMembership({
      ...form,
      photoPath,
      interests: form.interests
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });

    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    setPhoto(null);
    setSaved(true);
    await reload();
  };

  return (
    <>
      {head}

      <section className="section">
        <div className="container profile-wrap">
          <div className="status-row">
            <span className={`status-chip status-chip--${status.tone}`}>
              {status.isPaid ? <BadgeCheck size={15} /> : <Lock size={15} />} {status.label}
            </span>
            {status.isPaid && (
              <span className="status-chip status-chip--ok">
                <CreditCard size={15} /> Paid
              </span>
            )}
          </div>

          <p className="profile-note">{status.detail}</p>

          {!configured && (
            <p className="auth-card__error">Supabase is not configured, so nothing can be saved.</p>
          )}
          {error && (
            <p className="auth-card__error" role="alert">
              {error}
            </p>
          )}
          {saved && !error && <p className="auth-card__notice">Your membership details are saved.</p>}

          <form className="profile-form" onSubmit={onSubmit}>
            <h3 className="vol-profile__h">Step 1: your details</h3>

            <div className="profile-grid">
              <label>
                Full name *
                <input type="text" required autoComplete="name" value={form.fullName} onChange={set('fullName')} />
              </label>
              <label>
                Email *
                <input type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
              </label>
              <label>
                Country *
                <input type="text" required autoComplete="country-name" value={form.country} onChange={set('country')} />
              </label>
              <label>
                Phone
                <input type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} />
              </label>
              <label>
                School or employer
                <input type="text" value={form.institution} onChange={set('institution')} />
              </label>
              <label>
                Field of study or work
                <input type="text" value={form.fieldOfStudy} onChange={set('fieldOfStudy')} />
              </label>

              <label className="admin-span">
                Interests
                <input
                  type="text"
                  placeholder="Reading, public speaking, data analysis"
                  value={form.interests}
                  onChange={set('interests')}
                />
                <small>Separate them with commas.</small>
              </label>

              <label className="admin-span">
                About you
                <textarea rows={4} value={form.bio} onChange={set('bio')} />
                <small>A short paragraph. Shown in the directory only if you opt in below.</small>
              </label>

              <div className="admin-span">
                <AvatarPicker
                  value={photo}
                  onChange={setPhoto}
                  name={form.fullName}
                  label="Photo"
                  hint="Only the membership team can see this until your membership is confirmed."
                />
              </div>

              <label className="admin-span checkbox-row">
                <input type="checkbox" checked={form.consentPublic} onChange={set('consentPublic')} />
                <span>
                  Show my name, country, field and photo in the public member directory once my
                  membership is confirmed. Your email and phone are never published.
                </span>
              </label>
            </div>

            <div className="profile-actions">
              <button className="btn btn--crimson" type="submit" disabled={busy || !configured}>
                {busy ? <Loader2 size={18} className="spin" /> : <Save size={18} />}
                {busy ? 'Saving…' : row ? 'Save changes' : 'Save and continue to payment'}
              </button>
              <Link className="btn btn--outline-navy" to="/profile">
                Back to your dashboard
              </Link>
            </div>

            <p className="admin-dim">
              Questions? Email <a href={`mailto:${site.email}`}>{site.email}</a>.
            </p>
          </form>

          {/* Step two appears once there is a row for a payment to attach to. */}
          {row && status.canPay && <PaymentStep row={row} onDone={reload} />}

          {row && status.key === 'checking' && (
            <div className="placeholder">
              <Check size={30} strokeWidth={1.5} />
              <p>
                Your payment reference <strong>{row.payment_reference}</strong> is with the
                membership team. We’ll match it against the account and update your dashboard.
              </p>
              <Link className="btn btn--crimson" to="/profile">
                Back to your dashboard <ArrowRight size={16} />
              </Link>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
