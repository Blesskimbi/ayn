import { useEffect, useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { Loader2, Save, ShieldCheck, Clock, XCircle, Award } from 'lucide-react';
import { Loader2 as Spin, Upload, Image as ImageIcon } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { uploadApplicantPhoto, signedPhotoUrl } from '../lib/api.js';
import { optimiseImage, prettyBytes } from '../lib/optimise-image.js';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';
import {
  getMyVolunteerProfile,
  createMyVolunteerProfile,
  updateMyVolunteerProfile,
  signOut,
} from '../lib/api.js';

const EMPTY = {
  fullName: '',
  email: '',
  country: '',
  institution: '',
  occupation: '',
  fieldOfStudy: '',
  bio: '',
  skills: [],
  interests: [],
  links: {},
  motivation: '',
  availability: '',
  photoPath: null,
  consentPublic: false,
};

/**
 * The ambassador's own portrait.
 *
 * It used to be impossible to add one from this page: the column existed and
 * the directory rendered it, but the only way to fill it in was the seed
 * file. Uploads go to the private member-photos bucket, which the storage
 * policy already lets an owner write and replace; the directory signs the key
 * when it displays the card.
 */
function PhotoField({ value, onChange }) {
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!value) {
      setPreview(null);
      return undefined;
    }
    // A stored key is not a URL — the bucket is private, so it has to be
    // signed before it can go in an <img src>.
    signedPhotoUrl(value).then(({ data }) => {
      if (active) setPreview(data ?? null);
    });
    return () => {
      active = false;
    };
  }, [value]);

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
      setError('Photos must be 10 MB or smaller.');
      return;
    }

    setBusy(true);
    const shrunk = await optimiseImage(file, { maxEdge: 800 });
    const { data, error: err } = await uploadApplicantPhoto(shrunk.file);
    setBusy(false);
    e.target.value = '';

    if (err) {
      setError(err);
      return;
    }
    if (shrunk.changed) {
      setNote(`Optimised ${prettyBytes(shrunk.before)} to ${prettyBytes(shrunk.after)} before upload.`);
    }
    onChange(data.path);
  };

  return (
    <div className="admin-span">
      <span className="form-label">Profile photo</span>
      {preview ? (
        <img className="photo-pick__preview" src={preview} alt="Your profile photo" />
      ) : (
        <div className="photo-pick__empty" aria-hidden="true">
          <ImageIcon size={22} strokeWidth={1.5} />
        </div>
      )}
      <div className="photo-pick">
        <label className="photo-pick__drop">
          {busy ? <Spin size={18} className="spin" /> : <Upload size={18} />}
          <span>{busy ? 'Uploading…' : value ? 'Replace photo' : 'Upload a photo'}</span>
          <input type="file" accept="image/*" hidden onChange={onPick} disabled={busy} />
        </label>
        {value && (
          <button className="btn btn--outline-navy" type="button" onClick={() => onChange(null)}>
            Remove
          </button>
        )}
      </div>
      <p className="form-hint">
        {note || 'Large photos are resized and converted automatically. Shown only once your profile is approved and public.'}
      </p>
      {error && <p className="auth-card__error">{error}</p>}
    </div>
  );
}

const csv = (arr) => (arr ?? []).join(', ');
const parseCsv = (s) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

/** Status chip — mirrors the row's review state from the database. */
function StatusChip({ status, isMentor }) {
  const map = {
    approved: { Icon: ShieldCheck, label: 'Approved — visible in the directory', cls: 'ok' },
    pending: { Icon: Clock, label: 'Pending review', cls: 'wait' },
    rejected: { Icon: XCircle, label: 'Not approved', cls: 'bad' },
  };
  const { Icon, label, cls } = map[status] ?? map.pending;

  return (
    <div className="status-row">
      <span className={`status-chip status-chip--${cls}`}>
        <Icon size={15} /> {label}
      </span>
      {isMentor && (
        <span className="vol-badge">
          <Award size={13} /> Mentor
        </span>
      )}
    </div>
  );
}

export default function MyProfile() {
  useSeo(pageMeta('/profile'));

  const { user, profile, loading: authLoading, configured } = useAuth();
  const [row, setRow] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [state, setState] = useState('loading');
  const [msg, setMsg] = useState({ kind: '', text: '' });

  useEffect(() => {
    if (!user) return;

    getMyVolunteerProfile().then(({ data, error }) => {
      if (error) {
        setMsg({ kind: 'error', text: error });
        setState('ready');
        return;
      }
      if (data) {
        setRow(data);
        setForm({
          fullName: data.full_name ?? '',
          email: data.email ?? user.email,
          country: data.country ?? '',
          institution: data.institution ?? '',
          occupation: data.occupation ?? '',
          fieldOfStudy: data.field_of_study ?? '',
          bio: data.bio ?? '',
          skills: data.skills ?? [],
          interests: data.interests ?? [],
          links: data.links ?? {},
          motivation: data.motivation ?? '',
          availability: data.availability ?? '',
          photoPath: data.photo_path ?? null,
          consentPublic: Boolean(data.consent_public),
        });
      } else {
        setForm((f) => ({
          ...f,
          fullName: profile?.full_name ?? '',
          email: user.email ?? '',
        }));
      }
      setState('ready');
    });
  }, [user, profile?.full_name]);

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

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setMsg({ kind: '', text: '' });
    setState('saving');

    const result = row
      ? await updateMyVolunteerProfile(row.id, form)
      : await createMyVolunteerProfile(form, user.id);

    if (result.error) {
      setMsg({ kind: 'error', text: result.error });
      setState('ready');
      return;
    }

    const { data } = await getMyVolunteerProfile();
    setRow(data);
    setState('ready');
    setMsg({
      kind: 'ok',
      text: row
        ? 'Profile saved.'
        : 'Profile submitted. An administrator will review it before it appears in the ambassador directory.',
    });
  };

  return (
    <>
      <section className="page-head">
        <div className="container">
          <p className="eyebrow">Your account</p>
          <h1 className="h2">Ambassador profile</h1>
          <p>
            This is what appears on your public profile — but only once you opt in below and an
            administrator approves it.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container profile-wrap">
          {row && <StatusChip status={row.status} isMentor={row.is_mentor} />}

          {!configured && (
            <p className="auth-card__error">Supabase is not configured, so nothing can be saved.</p>
          )}

          <form className="profile-form" onSubmit={onSubmit}>
            <h3 className="vol-profile__h">About you</h3>
            <div className="profile-grid">
              <PhotoField value={form.photoPath} onChange={(photoPath) => set({ photoPath })} />
              <label>
                Full name
                <input required value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} />
              </label>
              <label>
                Email
                <input type="email" required value={form.email} onChange={(e) => set({ email: e.target.value })} />
              </label>
              <label>
                Country
                <input required value={form.country} onChange={(e) => set({ country: e.target.value })} />
              </label>
              <label>
                School or university
                <input value={form.institution} onChange={(e) => set({ institution: e.target.value })} />
              </label>
              <label>
                Job or occupation
                <input value={form.occupation} onChange={(e) => set({ occupation: e.target.value })} />
              </label>
              <label>
                Field of study
                <input value={form.fieldOfStudy} onChange={(e) => set({ fieldOfStudy: e.target.value })} />
              </label>
            </div>

            <label>
              Short bio
              <textarea
                rows={4}
                value={form.bio}
                onChange={(e) => set({ bio: e.target.value })}
                placeholder="A couple of sentences about you and what you do with AYN."
              />
            </label>

            <h3 className="vol-profile__h">Skills &amp; interests</h3>
            <div className="profile-grid">
              <label>
                Skills
                <input
                  value={csv(form.skills)}
                  onChange={(e) => set({ skills: parseCsv(e.target.value) })}
                  placeholder="Mentoring, Writing, Design"
                />
                <small>Comma separated.</small>
              </label>
              <label>
                Interests
                <input
                  value={csv(form.interests)}
                  onChange={(e) => set({ interests: parseCsv(e.target.value) })}
                  placeholder="Reading, Employability"
                />
                <small>Comma separated.</small>
              </label>
              <label>
                LinkedIn
                <input
                  value={form.links.linkedin ?? ''}
                  onChange={(e) => set({ links: { ...form.links, linkedin: e.target.value } })}
                  placeholder="https://linkedin.com/in/…"
                />
              </label>
              <label>
                Availability
                <input
                  value={form.availability}
                  onChange={(e) => set({ availability: e.target.value })}
                  placeholder="Weekends, two evenings a week…"
                />
              </label>
            </div>

            <label>
              Why you serve as an ambassador
              <textarea rows={3} value={form.motivation} onChange={(e) => set({ motivation: e.target.value })} />
              <small>Only administrators see this — it is not published.</small>
            </label>

            <label className="consent">
              <input
                type="checkbox"
                checked={form.consentPublic}
                onChange={(e) => set({ consentPublic: e.target.checked })}
              />
              <span>
                Show my profile in the public Ambassadors directory. Your email, motivation and
                availability are never published.
              </span>
            </label>

            {msg.text && (
              <p className={msg.kind === 'error' ? 'auth-card__error' : 'auth-card__notice'}>{msg.text}</p>
            )}

            <div className="profile-actions">
              <button className="btn btn--crimson" type="submit" disabled={state === 'saving' || !configured}>
                {state === 'saving' ? <Loader2 size={18} className="spin" /> : <Save size={18} />}
                {state === 'saving' ? 'Saving…' : row ? 'Save changes' : 'Submit profile'}
              </button>
              <button
                type="button"
                className="btn btn--outline-navy"
                onClick={async () => {
                  await signOut();
                  window.location.href = '/';
                }}
              >
                Sign out
              </button>
            </div>
          </form>

          <p className="profile-note">
            Approval status and mentor standing are set by administrators — the database rejects any
            attempt to change them here. <Link to="/volunteers">See the ambassador directory</Link>
          </p>
        </div>
      </section>
    </>
  );
}
