import { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ArrowRight, Loader2, MailCheck, ShieldAlert } from 'lucide-react';
import {
  signIn,
  signUp,
  resendConfirmation,
  requestPasswordReset,
  updatePassword,
  getMyRole,
} from '../lib/api.js';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { STAFF_ROLES } from '../lib/admin.js';
import { site } from '../data/content.js';
import { AvatarPicker } from '../components/AvatarPicker.jsx';
import { uploadApplicantPhoto } from '../lib/api.js';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';

/** Shared shell so sign-in and sign-up sit in the same frame. */
function AuthShell({ title, lead, children, footer }) {
  // Every account route is noindex: see PAGES in lib/seo.js. Reading the
  // path here rather than threading a prop through five callers keeps the
  // metadata tied to the URL, which is what it describes.
  const { pathname } = useLocation();
  useSeo(pageMeta(pathname));

  return (
    <section className="section section--tint">
      <div className="container auth-page">
        <div className="auth-card">
          <p className="eyebrow">{site.shortName}</p>
          <h1 className="h2">{title}</h1>
          <p className="auth-card__lead">{lead}</p>
          {children}
          <div className="auth-card__foot">{footer}</div>
        </div>
      </div>
    </section>
  );
}

/**
 * Where a freshly signed-in account belongs.
 *
 * /profile is the ambassador application form, which means nothing to someone
 * who signs in to run the site, staff go to the dashboard instead. A `from`
 * recorded by a protected route always wins: they were trying to reach that
 * page and the sign-in only interrupted them.
 */
function landingPath(role, from) {
  if (from) return from;
  return STAFF_ROLES.includes(role) ? '/admin' : '/profile';
}

/**
 * Only ever follow a relative in-app path. `next` arrives from the URL, so an
 * absolute one would turn this route into an open redirect.
 */
function safeNext(raw, fallback = '/profile') {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return fallback;
  return raw;
}

export function SignIn() {
  const navigate = useNavigate();
  const location = useLocation();
  const { configured } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);

    const { error: err } = await signIn(form.email, form.password);

    if (err) {
      setBusy(false);
      setError(err);
      return;
    }

    const { data: role } = await getMyRole();
    setBusy(false);
    navigate(landingPath(role, location.state?.from), { replace: true });
  };

  return (
    <AuthShell
      title="Welcome back"
      lead="Sign in to your AYN account."
      footer={
        <>
          New here? <Link to="/signup">Create an account</Link>
          <br />
          <Link to="/forgot-password">Forgot your password?</Link>
        </>
      }
    >
      {!configured && (
        <p className="auth-card__error">
          Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.
        </p>
      )}

      <form onSubmit={onSubmit} className="auth-form">
        <label>
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            autoComplete="current-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </label>

        {error && <p className="auth-card__error">{error}</p>}

        <button className="btn btn--crimson" type="submit" disabled={busy || !configured}>
          {busy ? <Loader2 size={18} className="spin" /> : <ArrowRight size={18} />}
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthShell>
  );
}

export function SignUp() {
  const navigate = useNavigate();
  const { configured } = useAuth();
  // communityOptIn defaults to true: the WhatsApp community is free, it is
  // already linked from every public page, and it is the thing a free account
  // is actually for. It is still a visible, unticked-able choice.
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    country: '',
    communityOptIn: true,
  });
  // Held as a File until submit. Uploading on selection would leave an
  // orphaned object in the bucket every time someone changed their mind.
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (form.password.length < 8) {
      setError('Use at least 8 characters for your password.');
      return;
    }

    setBusy(true);

    // Upload before creating the account: the object name has to travel with
    // the sign-up call so the handle_new_user trigger can attach it to the
    // new profile row. The bucket's INSERT policy already allows an
    // unauthenticated upload, the public membership form depends on it.
    let photoPath = null;
    if (photo) {
      const { data: up, error: upErr } = await uploadApplicantPhoto(photo);
      if (upErr) {
        setBusy(false);
        setError(`We couldn't upload that photo: ${upErr}`);
        return;
      }
      photoPath = up.path;
    }

    const { data, error: err } = await signUp(
      form.email,
      form.password,
      form.fullName,
      photoPath,
      form.communityOptIn,
      form.country
    );
    setBusy(false);

    if (err) {
      setError(err);
      return;
    }

    // Supabase deliberately answers a sign-up for an already-registered
    // address with a success-shaped response and sends nothing, otherwise
    // this form becomes a way to discover who has an account. It signals the
    // case by returning a user with no identities.
    //
    // Telling someone "we sent you a link" when nothing was sent leaves them
    // waiting on an email that will never arrive, which is exactly what
    // happened in testing. This keeps Supabase's ambiguity, it still does
    // not confirm whether the address is registered, while saying something
    // true and pointing at the way out.
    const alreadyRegistered =
      Array.isArray(data?.user?.identities) && data.user.identities.length === 0;

    if (alreadyRegistered) {
      setNotice(
        `If ${form.email} isn't already registered, a confirmation link is on its way. `
        + `If it is, sign in instead, or reset your password if you've forgotten it.`
      );
      return;
    }

    // With email confirmation switched on, Supabase returns a user but no
    // session. Say so rather than bouncing to a page that will be empty.
    if (!data?.session) {
      setNotice(`Account created. We sent a confirmation link to ${form.email}. Open it to finish signing up.`);
      return;
    }
    navigate('/profile', { replace: true });
  };

  const onResend = async () => {
    setError('');
    setBusy(true);
    const { error: err } = await resendConfirmation(form.email);
    setBusy(false);
    setNotice(err ? '' : `New confirmation link sent to ${form.email}.`);
    if (err) setError(err);
  };

  return (
    <AuthShell
      title="Create your free account"
      lead="A free AYN account and the general WhatsApp community, at no cost. Official membership, which carries a registration fee, is a separate step you can take whenever you are ready."
      footer={
        <>
          Already have an account? <Link to="/signin">Sign in</Link>
        </>
      }
    >
      {!configured && (
        <p className="auth-card__error">
          Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.
        </p>
      )}

      <form onSubmit={onSubmit} className="auth-form">
        <label>
          Full name
          <input
            type="text"
            required
            autoComplete="name"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          />
        </label>
        <label>
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <small>At least 8 characters.</small>
        </label>

        {/* The only profile detail sign-up asks for, and optional, because
            the complaint this form exists to answer is that joining is too
            much work. Blank is fine: the card simply omits the line. */}
        <label>
          Country (optional)
          <input
            type="text"
            autoComplete="country-name"
            value={form.country}
            onChange={(e) => setForm({ ...form, country: e.target.value })}
          />
          <small>Shown on your member profile, and used by the country filter.</small>
        </label>

        <AvatarPicker
          value={photo}
          onChange={setPhoto}
          name={form.fullName}
          label="Profile photo (optional)"
          hint="JPEG, PNG or WebP, up to 5 MB. You can add or change this later."
        />

        {/* Said before the button, not after it: an account now publishes a
            profile, and somebody deciding whether to create one has to know
            that before they do, not once it is already on the site. */}
        <p className="auth-card__notice">
          <strong>Your profile is public.</strong> Your name, photo and country appear on the{' '}
          <Link to="/members">AYN Members page</Link> as soon as your account exists. Your email
          address and password never do.
        </p>

        {/* The free tier, stated as the free tier. The link is the one
            general AYN community that already exists; this records the
            choice, and the dashboard is where the invite is handed over. */}
        <label className="consent">
          <input
            type="checkbox"
            checked={form.communityOptIn}
            onChange={(e) => setForm({ ...form, communityOptIn: e.target.checked })}
          />
          <span>
            <strong>Join the AYN General Community.</strong> Free. Once you have signed in you
            can open the AYN WhatsApp community from your dashboard, where cohort
            announcements and session reminders happen.
          </span>
        </label>

        <p className="auth-card__fineprint">
          A free account is not official AYN membership. Becoming a registered member carries a
          one-off registration fee and is a separate step, from your dashboard or{' '}
          <Link to="/join">the membership page</Link>.
        </p>

        {error && <p className="auth-card__error">{error}</p>}
        {notice && <p className="auth-card__notice">{notice}</p>}

        {notice ? (
          <button className="btn btn--outline-navy" type="button" disabled={busy} onClick={onResend}>
            {busy ? <Loader2 size={18} className="spin" /> : <MailCheck size={18} />}
            Didn’t get it? Send again
          </button>
        ) : (
          <button className="btn btn--crimson" type="submit" disabled={busy || !configured}>
            {busy ? <Loader2 size={18} className="spin" /> : <ArrowRight size={18} />}
            {busy ? 'Creating account…' : 'Create account'}
          </button>
        )}
      </form>
    </AuthShell>
  );
}

/* ------------------------------------------------------------ email links */
/**
 * Landing page for every link Supabase emails (confirmation and recovery).
 *
 * The client is configured with detectSessionInUrl, so by the time this
 * mounts supabase-js may already have consumed the `#access_token=…` fragment
 * and established a session. When the link has expired or was already used,
 * no session appears and Supabase leaves `#error=…&error_description=…`
 * behind instead, this reads whichever turned up and explains it, rather
 * than stranding the visitor on a blank screen.
 */
export function AuthCallback() {
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState('working');
  const [message, setMessage] = useState('');

  useEffect(() => {
    // Capture both before supabase-js or the router can rewrite the URL.
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const query = new URLSearchParams(window.location.search);
    const next = safeNext(query.get('next'));

    const describedError =
      hash.get('error_description') ||
      query.get('error_description') ||
      hash.get('error') ||
      query.get('error');

    if (!supabase) {
      setState('error');
      setMessage('Supabase is not configured for this deployment.');
      return;
    }

    let done = false;
    const settle = (ok, text) => {
      if (done) return;
      done = true;
      if (ok) {
        navigate(next, { replace: true });
      } else {
        setState('error');
        setMessage(text);
      }
    };

    // A session may land either before or after this effect runs, so watch
    // for both.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) settle(true);
    });

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) settle(true);
      else if (describedError) settle(false, describedError.replace(/\+/g, ' '));
      else {
        // Give detectSessionInUrl a moment before declaring the link dead.
        setTimeout(
          () =>
            settle(
              false,
              'That link has expired or has already been used. Request a new one below.'
            ),
          2500
        );
      }
    });

    return () => sub.subscription.unsubscribe();
  }, [navigate, location]);

  if (state === 'working') {
    return (
      <AuthShell title="Confirming…" lead="One moment while we verify your link." footer={null}>
        <div className="vol-loading">
          <Loader2 size={26} className="spin" />
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="That link didn’t work"
      lead={message}
      footer={
        <>
          <Link to="/signin">Back to sign in</Link>
          {' · '}
          <Link to="/forgot-password">Send a new link</Link>
        </>
      }
    >
      <p className="auth-card__error">
        <ShieldAlert size={16} /> Confirmation links can only be used once, and expire after a
        short time.
      </p>
    </AuthShell>
  );
}

/* --------------------------------------------------------- password reset */
export function ForgotPassword() {
  const { configured } = useAuth();
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { error: err } = await requestPasswordReset(email);
    setBusy(false);
    if (err) setError(err);
    // Deliberately the same message either way: revealing whether an address
    // has an account lets anyone enumerate members.
    else setNotice(`If ${email} has an account, a reset link is on its way.`);
  };

  return (
    <AuthShell
      title="Reset your password"
      lead="We’ll email you a link to choose a new one."
      footer={<Link to="/signin">Back to sign in</Link>}
    >
      <form onSubmit={onSubmit} className="auth-form">
        <label>
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        {error && <p className="auth-card__error">{error}</p>}
        {notice && <p className="auth-card__notice">{notice}</p>}

        <button className="btn btn--crimson" type="submit" disabled={busy || !configured}>
          {busy ? <Loader2 size={18} className="spin" /> : <ArrowRight size={18} />}
          {busy ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
    </AuthShell>
  );
}

/** Reached from the recovery email, which has already created a session. */
export function UpdatePassword() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Use at least 8 characters for your password.');
      return;
    }
    setBusy(true);
    const { error: err } = await updatePassword(password);
    setBusy(false);
    if (err) setError(err);
    else navigate('/profile', { replace: true });
  };

  if (!loading && !user) {
    return (
      <AuthShell
        title="Link required"
        lead="Open the reset link from your email to set a new password."
        footer={<Link to="/forgot-password">Send a reset link</Link>}
      >
        <p className="auth-card__error">This page needs an active recovery link.</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" lead="Then you’ll be signed in." footer={null}>
      <form onSubmit={onSubmit} className="auth-form">
        <label>
          New password
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <small>At least 8 characters.</small>
        </label>

        {error && <p className="auth-card__error">{error}</p>}

        <button className="btn btn--crimson" type="submit" disabled={busy}>
          {busy ? <Loader2 size={18} className="spin" /> : <ArrowRight size={18} />}
          {busy ? 'Saving…' : 'Save password'}
        </button>
      </form>
    </AuthShell>
  );
}
