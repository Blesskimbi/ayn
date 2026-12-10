import { useEffect, useRef, useState } from 'react';
import { Upload, X, UserRound } from 'lucide-react';
import { optimiseImage, prettyBytes } from '../lib/optimise-image.js';

/**
 * One profile-picture control, used by sign-up, the membership form and the
 * ambassador dashboard, so all three validate the same way and look the same.
 *
 * It does NOT upload. It hands the caller a File and the caller uploads it
 * when the form is submitted. That ordering matters: a picker that uploads on
 * selection leaves an orphaned object in the bucket every time somebody
 * changes their mind, and those objects belong to nobody, so nothing ever
 * cleans them up.
 *
 * The preview is a local object URL rather than a round trip through storage.
 * The member-photos bucket is private and a stored object is only readable
 * once a row points at it, so a freshly uploaded picture is literally
 * unreadable until the form is saved — previewing from storage would show a
 * broken image at exactly the moment the user wants reassurance.
 *
 * Props
 *   value        the File currently chosen, or null
 *   onChange     (File | null) => void
 *   existingUrl  a displayable URL for an already-saved picture
 *   name         used for the monogram fallback
 *   label        field label
 *   hint         text under the control; an error replaces it
 */

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024; // matches the bucket's file_size_limit

const initialsOf = (name) =>
  (name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || null;

export function AvatarPicker({
  value,
  onChange,
  existingUrl = null,
  name = '',
  label = 'Profile photo',
  hint = 'JPEG, PNG or WebP, up to 5 MB. Large photos are resized automatically.',
}) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  // Revoke the previous object URL whenever it is replaced, and on unmount.
  useEffect(() => {
    if (!value) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(value);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  const shown = preview ?? existingUrl;
  const initials = initialsOf(name);

  const onPick = async (e) => {
    const file = e.target.files?.[0];
    // Let the same file be chosen again after a Remove.
    e.target.value = '';
    if (!file) return;

    setError('');
    setNote('');

    if (!ALLOWED.includes(file.type)) {
      setError('That file is not a JPEG, PNG or WebP image.');
      onChange(null);
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`That photo is ${prettyBytes(file.size)}. The limit is 5 MB.`);
      onChange(null);
      return;
    }

    // Resized and converted here so nobody has to know to do it, and so a
    // 4000px phone photo does not become a 4000px avatar.
    setBusy(true);
    const result = await optimiseImage(file, { maxEdge: 800 });
    setBusy(false);

    if (result.changed) {
      setNote(`Resized from ${prettyBytes(result.before)} to ${prettyBytes(result.after)}.`);
    }
    onChange(result.file);
  };

  const remove = () => {
    setError('');
    setNote('');
    onChange(null);
  };

  return (
    <div className="avatar-pick admin-span">
      <span className="form-label" id="avatar-pick-label">
        {label}
      </span>

      <div className="avatar-pick__row">
        {shown ? (
          <img className="avatar-pick__preview" src={shown} alt="Your profile photo, as it will appear" />
        ) : (
          <div className="avatar-pick__preview avatar-pick__preview--empty" aria-hidden="true">
            {initials ? <span>{initials}</span> : <UserRound size={26} strokeWidth={1.5} />}
          </div>
        )}

        <div className="avatar-pick__actions">
          <label className="photo-pick__drop">
            <Upload size={18} />
            <span>{shown ? 'Replace photo' : 'Choose a photo'}</span>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={onPick}
              disabled={busy}
              aria-labelledby="avatar-pick-label"
              aria-describedby="avatar-pick-hint"
            />
          </label>

          {value && (
            <button type="button" className="btn btn--outline-navy" onClick={remove}>
              <X size={16} /> Remove
            </button>
          )}
        </div>
      </div>

      <p
        className={error ? 'auth-card__error' : 'form-hint'}
        id="avatar-pick-hint"
        role={error ? 'alert' : undefined}
      >
        {busy ? 'Preparing your photo…' : error || note || hint}
      </p>
    </div>
  );
}
