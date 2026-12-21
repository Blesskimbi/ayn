import { useEffect, useState } from 'react';
import { MapPin, GraduationCap, BadgeCheck, Globe, Award, HandHeart } from 'lucide-react';

/**
 * One member's card, wherever members are listed.
 *
 * /members, /ambassadors and /volunteers are the same member profiles filtered
 * differently, so they share this card rather than each drawing their own. A
 * row comes from list_directory_members() and carries four independent
 * booleans; see
 * docs/superpowers/specs/2026-12-21-member-designations-design.md.
 *
 * Not a link: a member has no profile page of their own. Everything the
 * directory is allowed to publish is already here.
 */

/** Monogram stand-in when a member has not uploaded a photo. */
export function MemberAvatar({ name, photo }) {
  // A stored photo_path can outlive the file it points at. Fall back to the
  // monogram rather than leaving a broken-image icon on someone's card.
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [photo]);

  const initials = (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  if (photo && !broken) {
    return (
      <img
        className="vol__photo vol__photo--md"
        src={photo}
        alt={name ? `${name}, AYN member` : ''}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <div className="vol__photo vol__photo--md vol__photo--fallback" aria-hidden="true">
      <span>{initials}</span>
    </div>
  );
}

/**
 * What a member is, at a glance.
 *
 * Four independent facts, not one status: the registration fee being
 * confirmed says nothing about holding a designation, and the two
 * designations say nothing about each other. Mentor only ever accompanies
 * Volunteer, so it is rendered after it.
 */
export function MemberBadges({ row }) {
  const badges = [
    row.is_paid && { key: 'paid', Icon: BadgeCheck, label: 'Registered member', tone: 'paid' },
    row.is_ambassador && { key: 'amb', Icon: Globe, label: 'Ambassador', tone: 'amb' },
    row.is_volunteer && { key: 'vol', Icon: HandHeart, label: 'Volunteer', tone: 'vol' },
    row.is_mentor && { key: 'mentor', Icon: Award, label: 'Mentor', tone: 'mentor' },
  ].filter(Boolean);

  if (badges.length === 0) return null;

  return (
    <div className="badge-row">
      {badges.map(({ key, Icon, label, tone }) => (
        <span className={`vol-badge vol-badge--${tone}`} key={key}>
          <Icon size={13} /> {label}
        </span>
      ))}
    </div>
  );
}

export function MemberCard({ row, photo }) {
  return (
    <article className="vol-card vol-card--static">
      <MemberAvatar name={row.full_name} photo={photo} />
      <div className="vol-card__body">
        <MemberBadges row={row} />
        <h3>{row.full_name}</h3>
        {row.country && (
          <p className="vol-card__meta">
            <MapPin size={14} /> {row.country}
          </p>
        )}
        {row.field_of_study && (
          <p className="vol-card__meta">
            <GraduationCap size={14} /> {row.field_of_study}
          </p>
        )}
        {row.bio && <p className="vol-card__bio">{row.bio}</p>}
      </div>
    </article>
  );
}
