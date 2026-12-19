import { useEffect, useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { Loader2, Save, ShieldCheck, Clock, XCircle, Award, Lock, ArrowLeft, ArrowRight } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { uploadApplicantPhoto, signedPhotoUrl, updateMyAvatarPath } from '../lib/api.js';
import { AvatarPicker } from '../components/AvatarPicker.jsx';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';
import {
  getMyMembership,
  getMyVolunteerProfile,
  saveMyVolunteerProfile,
} from '../lib/api.js';
import { membershipState } from '../lib/membership.js';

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

const csv = (arr) => (arr ?? []).join(', ');
const parseCsv = (s) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

/** Status chip: mirrors the row's review state from the database. */
function StatusChip({ status, isMentor }) {
  const map = {
    approved: { Icon: ShieldCheck, label: 'Approved: visible in the directory', cls: 'ok' },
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
  useSeo(pageMeta('/profile/ambassador'));

  const { user, profile, loading: authLoading, configured } = useAuth();
  const [row, setRow] = useState(null);
  // Volunteering is open to registered members only. The database enforces
  // that in save_my_volunteer_profile(); this is so somebody who is not
  // eligible is told why instead of filling in a form that will be refused.
  const [membership, setMembership] = useState(null);
  const [membershipLoaded, setMembershipLoaded] = useState(false);
  const [form, setForm] = useState(EMPTY);
  // A newly chosen File, uploaded on save; and a signed URL for whatever is
  // already stored, which is private and so has to be signed to be shown.
  const [photo, setPhoto] = useState(null);
  const [savedPhotoUrl, setSavedPhotoUrl] = useState(null);
  const [state, setState] = useState('loading');
  const [msg, setMsg] = useState({ kind: '', text: '' });

  useEffect(() => {
    if (!user) return;
    getMyMembership().then(({ data }) => {
      setMembership(data ?? null);
      setMembershipLoaded(true);
    });
  }, [user]);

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

  // member-photos is private, so a stored object name is not a URL. Sign it
  // for the preview; it resolves only because the row already points at it,
  // which is what makes the viewer its owner.
  useEffect(() => {
    let active = true;
    if (!form.photoPath) {
      setSavedPhotoUrl(null);
      return undefined;
    }
    signedPhotoUrl(form.photoPath).then(({ data }) => {
      if (active) setSavedPhotoUrl(data ?? null);
    });
    return () => {
      active = false;
    };
  }, [form.photoPath]);

  if (authLoading) {
    return (
      <section className="section">
        <div className="container vol-loading">
          <Loader2 size={26} className="spin" />
        </div>
      </section>
    );
  }

  if (!user) return <Navigate to="/signin" replace state={{ from: '/profile/ambassador' }} />;

  // An existing ambassador is never locked out of their own profile, even if
  // they predate paid membership: save_my_volunteer_profile() grants the same
  // exemption, and withdrawing an ambassador is an administrator's job, not a
  // side effect of a pricing change.
  const eligible = membershipState(membership).isPaid || Boolean(row);

  if (state === 'ready' && membershipLoaded && !eligible) {
    return (
      <>
        <section className="page-head">
          <div className="container">
            <p className="eyebrow">Members only</p>
            <h1 className="h2">Volunteering is for registered members</h1>
          </div>
        </section>
        <section className="section">
          <div className="container profile-wrap">
            <div className="placeholder">
              <Lock size={30} strokeWidth={1.5} />
              <p>
                Ambassadors facilitate sessions, mentor members and help run the community. To
                volunteer, complete your official membership registration and have your
                registration fee confirmed by the membership team.
              </p>
              <Link className="btn btn--crimson" to="/join">
                Register as a member <ArrowRight size={16} />
              </Link>
              <Link className="btn btn--outline-navy" to="/profile">
                Back to your dashboard
              </Link>
            </div>
          </div>
        </section>
      </>
    );
  }

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setMsg({ kind: '', text: '' });
    setState('saving');

    // Upload first so a storage failure cannot leave the row pointing at an
    // object that does not exist.
    let photoPath = form.photoPath;
    if (photo) {
      const { data: up, error: upErr } = await uploadApplicantPhoto(photo);
      if (upErr) {
        setMsg({ kind: 'error', text: `We couldn't upload that photo: ${upErr}` });
        setState('ready');
        return;
      }
      photoPath = up.path;
    }

    // One call. Whether this creates or updates is decided on the server from
    // auth.uid(), not from component state, deciding it here is what produced
    // duplicate profiles when the read of the existing row failed.
    const result = await saveMyVolunteerProfile({ ...form, photoPath });

    if (result.error) {
      setMsg({ kind: 'error', text: result.error });
      setState('ready');
      return;
    }

    // Keep the account avatar in step. The two serve different purposes,
    // this one is private to the account, the volunteer row's copy is what
    // the directory publishes after approval, but a person who sets their
    // picture here means both.
    if (photoPath !== form.photoPath || photo) {
      await updateMyAvatarPath(photoPath);
    }

    const { data } = await getMyVolunteerProfile();
    setRow(data);
    setForm((f) => ({ ...f, photoPath }));
    setPhoto(null);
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
          <p className="eyebrow">Members only</p>
          <h1 className="h2">Ambassador profile</h1>
          <p>
            Your interest in volunteering with AYN. This is what appears on your public profile,
            but only once you opt in below and an administrator approves it.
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
              <AvatarPicker
                value={photo}
                onChange={setPhoto}
                existingUrl={savedPhotoUrl}
                name={form.fullName}
                label="Profile photo"
                hint="Shown on your public ambassador card once an administrator approves your profile."
              />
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
              <small>Only administrators see this; it is not published.</small>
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
              <Link className="btn btn--outline-navy" to="/profile">
                <ArrowLeft size={16} /> Back to your dashboard
              </Link>
            </div>
          </form>

          <p className="profile-note">
            Approval status and mentor standing are set by administrators; the database rejects any
            attempt to change them here. <Link to="/volunteers">See the ambassador directory</Link>
          </p>
        </div>
      </section>
    </>
  );
}
