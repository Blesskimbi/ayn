import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ArrowRight, Loader2 } from 'lucide-react';
import { signIn, signUp } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { site } from '../data/content.js';

/** Shared shell so sign-in and sign-up sit in the same frame. */
function AuthShell({ title, lead, children, footer }) {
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
    setBusy(false);

    if (err) {
      setError(err);
      return;
    }
    navigate(location.state?.from ?? '/profile', { replace: true });
  };

  return (
    <AuthShell
      title="Welcome back"
      lead="Sign in to manage your volunteer profile."
      footer={
        <>
          New here? <Link to="/signup">Create an account</Link>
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
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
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
    const { data, error: err } = await signUp(form.email, form.password, form.fullName);
    setBusy(false);

    if (err) {
      setError(err);
      return;
    }

    // With email confirmation switched on, Supabase returns a user but no
    // session. Say so rather than bouncing to a page that will be empty.
    if (!data?.session) {
      setNotice('Account created. Check your email to confirm it, then sign in.');
      return;
    }
    navigate('/profile', { replace: true });
  };

  return (
    <AuthShell
      title="Join the community"
      lead="Create an account to build your volunteer profile. An administrator reviews new profiles before they appear in the directory."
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

        {error && <p className="auth-card__error">{error}</p>}
        {notice && <p className="auth-card__notice">{notice}</p>}

        <button className="btn btn--crimson" type="submit" disabled={busy || !configured}>
          {busy ? <Loader2 size={18} className="spin" /> : <ArrowRight size={18} />}
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  );
}
