import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Loader2, Check, Upload, X } from 'lucide-react';
import { submitMembership, uploadApplicantPhoto } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { membership, site } from '../data/content.js';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';

/**
 * Public membership application.
 *
 * Deliberately open to signed-out visitors: public.members.user_id is
 * nullable and the insert policy admits `anon`, because people apply before
 * they have an account. RLS pins the row to pending/unreviewed, so nothing
 * here can self-approve.
 *
 * Photos go to the private `member-photos` bucket. Anyone may upload, only an
 * administrator may read — which is what lets a photo be reviewed before the
 * profile is ever published.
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

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // matches the bucket's file_size_limit
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function Join() {
  useSeo(pageMeta('/join'));

  const { user, profile } = useAuth();
  const [form, setForm] = useState(() => ({
    ...EMPTY,
    fullName: profile?.full_name ?? '',
    email: profile?.email ?? user?.email ?? '',
  }));
  const [photo, setPhoto] = useState(null); // { file, preview }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const set = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const onPickPhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    // Check here as well as in the bucket: a client-side message is far more
    // useful than the storage API's error after a slow failed upload.
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Photos must be a JPEG, PNG or WebP image.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError('That photo is larger than 5 MB. Please choose a smaller one.');
      e.target.value = '';
      return;
    }
    setPhoto({ file, preview: URL.createObjectURL(file) });
  };

  const clearPhoto = () => {
    if (photo?.preview) URL.revokeObjectURL(photo.preview);
    setPhoto(null);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);

    // Upload first: if storage fails there is no half-saved application, and
    // the applicant can simply press submit again.
    let photoPath = null;
    if (photo) {
      const { data, error: upErr } = await uploadApplicantPhoto(photo.file);
      if (upErr) {
        setBusy(false);
        setError(`We couldn’t upload that photo: ${upErr}`);
        return;
      }
      photoPath = data.path;
    }

    const { error: err } = await submitMembership({
      ...form,
      photoPath,
      interests: form.interests
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });

    setBusy(false);
    if (err) {
      setError(`We couldn’t send that: ${err}`);
      return;
    }
    setDone(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (done) {
    return (
      <>
        <section className="page-head">
          <div className="container">
            <p className="eyebrow">{membership.eyebrow}</p>
            <h1 className="h2">Application received</h1>
          </div>
        </section>
        <section className="section">
          <div className="container">
            <div className="placeholder">
              <Check size={30} strokeWidth={1.5} />
              <p>
                Thank you. Your application is with the membership team — they review every one
                before a profile is published. We’ll reply to <strong>{form.email}</strong>.
              </p>
              <Link className="btn btn--crimson" to="/">
                Back to the homepage <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <section className="page-head">
        <div className="container">
          <p className="eyebrow">{membership.eyebrow}</p>
          <h1 className="h2">{membership.title}</h1>
          <p>{membership.body}</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <form className="profile-form" onSubmit={onSubmit}>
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
                <span className="form-label">Photo</span>
                {photo ? (
                  <div className="photo-pick">
                    <img src={photo.preview} alt="" className="photo-pick__preview" />
                    <button className="btn btn--outline-navy" type="button" onClick={clearPhoto}>
                      <X size={16} /> Remove
                    </button>
                  </div>
                ) : (
                  <label className="photo-pick__drop">
                    <Upload size={18} />
                    <span>Choose a photo — JPEG, PNG or WebP, up to 5 MB</span>
                    <input type="file" accept={ALLOWED_TYPES.join(',')} onChange={onPickPhoto} hidden />
                  </label>
                )}
                <small>
                  Only the membership team can see this until your application is approved.
                </small>
              </div>

              <label className="admin-span checkbox-row">
                <input type="checkbox" checked={form.consentPublic} onChange={set('consentPublic')} />
                <span>
                  Show my name, country, field and photo in the public member directory once my
                  application is approved. Your email and phone are never published.
                </span>
              </label>
            </div>

            {error && (
              <p className="auth-card__error" role="alert">
                {error}
              </p>
            )}

            <div className="profile-actions">
              <button className="btn btn--crimson" type="submit" disabled={busy}>
                {busy ? <Loader2 size={18} className="spin" /> : <ArrowRight size={18} />}
                {busy ? 'Sending…' : 'Submit application'}
              </button>
            </div>

            <p className="admin-dim">
              Questions? Email <a href={`mailto:${site.email}`}>{site.email}</a>.
            </p>
          </form>
        </div>
      </section>
    </>
  );
}
