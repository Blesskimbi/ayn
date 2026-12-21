import { requireClient } from './supabase.js';

/**
 * Admin data access.
 *
 * Every function here is gated twice: the UI hides the routes from non-admins,
 * and the database refuses them regardless. Each RPC checks private.is_admin()
 * in its own body, so a crafted request from a signed-in member fails with
 * "Administrator access required" rather than returning data.
 *
 * Members and volunteers go through RPCs because their PII columns (email,
 * phone, motivation) are granted to no role. Content tables use ordinary
 * queries, admins hold real grants there, and RLS allows the writes.
 */

const fail = (error) => ({ data: null, error });
const unwrap = ({ data, error }) => ({ data, error: error?.message ?? null });

/* ------------------------------------------------------------------ stats */

export async function getDashboardStats() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(await guard.client.rpc('admin_dashboard_stats'));
}

/** Merged feed across members, volunteers, messages and registrations. */
export async function getRecentActivity(limit = 20) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(await guard.client.rpc('admin_recent_activity', { p_limit: limit }));
}

/* ------------------------------------------------------------------ staff */

/**
 * Staff and roles. Both RPCs are super_admin only, in the database, the UI
 * hiding this tab is a convenience, not the control.
 */
export async function listStaff() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(await guard.client.rpc('admin_list_staff'));
}

export async function setRole(userId, role) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(await guard.client.rpc('admin_set_role', { p_user_id: userId, p_role: role }));
}

export const ROLES = [
  { id: 'super_admin', label: 'Super admin', blurb: 'Everything, including assigning roles' },
  { id: 'admin', label: 'Admin', blurb: 'Every section except assigning roles' },
  { id: 'content_manager', label: 'Content manager', blurb: 'Events, posts, testimonials, people' },
  { id: 'membership_manager', label: 'Membership manager', blurb: 'Applications and messages' },
  { id: 'mentor', label: 'Mentor', blurb: 'Volunteer with mentor standing' },
  { id: 'volunteer', label: 'Ambassador', blurb: 'Default for a new account' },
  { id: 'member', label: 'Member', blurb: 'No staff access' },
];

export const STAFF_ROLES = ['super_admin', 'admin', 'content_manager', 'membership_manager'];

/* ----------------------------------------------------------- member edit */

export async function updateMember(id, form) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(
    await guard.client.rpc('admin_update_member', {
      p_id: id,
      p_full_name: form.full_name,
      p_email: form.email,
      p_country: form.country,
      p_phone: form.phone || null,
      p_institution: form.institution || null,
      p_field_of_study: form.field_of_study || null,
      p_bio: form.bio || null,
      p_interests: form.interests ?? null,
      p_consent_public: form.consent_public ?? null,
    })
  );
}

export async function setMemberVisibility(id, isPublic) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(
    await guard.client.rpc('admin_set_member_visibility', { p_id: id, p_public: isPublic })
  );
}

/**
 * Grant or withdraw the Ambassador designation.
 *
 * A designation, not a permission and not a payment: a member may be an
 * ambassador whether or not their registration fee is confirmed, and whether
 * or not they also hold a volunteer profile.
 */
export async function setMemberAmbassador(id, isAmbassador) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(
    await guard.client.rpc('admin_set_member_ambassador', {
      p_id: id,
      p_is: isAmbassador,
    })
  );
}

/* ---------------------------------------------------- event registrations */

export async function listEventRegistrations(eventId = null) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(
    await guard.client.rpc('admin_list_event_registrations', { p_event_id: eventId })
  );
}

/* ------------------------------------------------------------- media ---- */

/**
 * Image for an event, post or published profile. Goes to public-media, which
 * is a public bucket, only put things here that are meant to be seen. An
 * applicant's photo belongs in member-photos and is handled by api.js.
 */
export async function uploadPublicMedia(file) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const path = `${crypto.randomUUID()}.${ext}`;

  const { error } = await guard.client.storage
    .from('public-media')
    .upload(path, file, { cacheControl: '31536000', upsert: false });

  return { data: error ? null : { path }, error: error?.message ?? null };
}

/** Signed URL for a private applicant photo, so staff can review it. */
export async function reviewPhotoUrl(path, expiresIn = 600) {
  const guard = requireClient();
  if (!guard.ok || !path) return { data: null, error: null };
  if (/^https?:\/\//i.test(path) || path.startsWith('/')) return { data: path, error: null };

  const { data, error } = await guard.client.storage
    .from('member-photos')
    .createSignedUrl(path, expiresIn);

  return { data: data?.signedUrl ?? null, error: error?.message ?? null };
}

/* ------------------------------------------------------------ applications */

export async function listMembers(status = null) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(await guard.client.rpc('admin_list_members', { p_status: status }));
}

export async function reviewMember(id, status, note = null) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(
    await guard.client.rpc('admin_review_member', { p_id: id, p_status: status, p_note: note })
  );
}

/**
 * Confirm or reject a member's registration fee.
 *
 * Confirming is what makes somebody an official member, so the database
 * approves the membership in the same statement rather than leaving a second
 * step for someone to forget. A suspended membership stays suspended.
 */
/**
 * Confirm or reject a declared registration-fee payment.
 *
 * `settlesFee` is the instalment decision: true means this payment completes
 * the fee, which confirms the membership; false means the money arrived but
 * the fee is not settled, which leaves the member part-paid and free to
 * declare the next instalment. It is ignored when `verified` is false.
 */
export async function verifyMemberPayment(id, verified, note = null, settlesFee = true) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(
    await guard.client.rpc('admin_verify_member_payment', {
      p_id: id,
      p_verified: verified,
      p_note: note,
      p_settles_fee: settlesFee,
    })
  );
}

export async function listVolunteers(status = null) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(await guard.client.rpc('admin_list_volunteers', { p_status: status }));
}

/** `isMentor` null leaves mentor standing untouched. */
export async function reviewVolunteer(id, status, isMentor = null, note = null) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(
    await guard.client.rpc('admin_review_volunteer', {
      p_id: id,
      p_status: status,
      p_is_mentor: isMentor,
      p_note: note,
    })
  );
}

/* --------------------------------------------------------------- messages */

export async function listMessages(handled = null) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(await guard.client.rpc('admin_list_contact_messages', { p_handled: handled }));
}

export async function markMessageHandled(id, handled = true) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(
    await guard.client.rpc('admin_mark_contact_handled', { p_id: id, p_handled: handled })
  );
}

/* ---------------------------------------------------------------- content */

/**
 * Content tables share one shape: list newest first, insert, update, delete.
 * Each table names the column that controls publication so the UI can toggle
 * it without knowing the schema.
 */
export const CONTENT = {
  events: {
    table: 'events',
    label: 'Events',
    publishField: 'status',
    publishOn: 'published',
    publishOff: 'draft',
    order: 'created_at',
    imageField: 'image_path',
    fields: [
      { key: 'title', label: 'Title', required: true },
      { key: 'slug', label: 'Slug', required: true, slugFrom: 'title' },
      { key: 'summary', label: 'Summary', type: 'textarea' },
      { key: 'body', label: 'Full description', type: 'textarea' },
      { key: 'location', label: 'Location' },
      { key: 'starts_at', label: 'Starts at', type: 'datetime-local' },
      { key: 'ends_at', label: 'Ends at', type: 'datetime-local' },
    ],
  },
  posts: {
    table: 'posts',
    label: 'Blog posts',
    publishField: 'status',
    publishOn: 'published',
    publishOff: 'draft',
    order: 'created_at',
    imageField: 'image_path',
    fields: [
      { key: 'title', label: 'Title', required: true },
      { key: 'slug', label: 'Slug', required: true, slugFrom: 'title' },
      { key: 'excerpt', label: 'Excerpt', type: 'textarea' },
      { key: 'body', label: 'Article', type: 'textarea', rows: 8 },
      { key: 'category', label: 'Category' },
      { key: 'published_at', label: 'Published at', type: 'datetime-local' },
    ],
  },
  testimonials: {
    table: 'testimonials',
    label: 'Testimonials',
    publishField: 'is_published',
    publishOn: true,
    publishOff: false,
    order: 'created_at',
    fields: [
      { key: 'author_name', label: 'Author', required: true },
      { key: 'author_role', label: 'Role' },
      { key: 'quote', label: 'Quote', type: 'textarea' },
      { key: 'rating', label: 'Stars (1 to 5)', type: 'number' },
      { key: 'video_url', label: 'Video URL' },
      { key: 'sort_order', label: 'Sort order', type: 'number' },
    ],
  },
  leadership: {
    table: 'leadership',
    label: 'Leadership',
    publishField: 'is_published',
    publishOn: true,
    publishOff: false,
    order: 'sort_order',
    imageField: 'photo_path',
    // Both leadership and ambassadors live in one table, separated by `kind`.
    // Pinning it here means a row created from this tab can never appear in
    // the other list by accident.
    fixed: { kind: 'leadership' },
    filter: { column: 'kind', value: 'leadership' },
    fields: [
      { key: 'full_name', label: 'Name', required: true },
      { key: 'role_title', label: 'Role', required: true },
      { key: 'country', label: 'Country' },
      { key: 'email', label: 'Email' },
      { key: 'bio', label: 'Bio', type: 'textarea' },
      { key: 'responsibilities', label: 'Responsibilities', type: 'textarea' },
      { key: 'initials', label: 'Initials' },
      { key: 'sort_order', label: 'Sort order', type: 'number' },
    ],
  },
  ambassadors: {
    table: 'leadership',
    label: 'Ambassadors',
    publishField: 'is_published',
    publishOn: true,
    publishOff: false,
    order: 'sort_order',
    imageField: 'photo_path',
    fixed: { kind: 'ambassador' },
    filter: { column: 'kind', value: 'ambassador' },
    fields: [
      { key: 'full_name', label: 'Name', required: true },
      { key: 'role_title', label: 'Title', required: true },
      { key: 'country', label: 'Country', required: true },
      { key: 'email', label: 'Email' },
      { key: 'bio', label: 'Bio', type: 'textarea' },
      { key: 'responsibilities', label: 'Responsibilities', type: 'textarea' },
      { key: 'initials', label: 'Initials' },
      { key: 'sort_order', label: 'Sort order', type: 'number' },
    ],
  },
};

export async function listContent(kind) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  const cfg = CONTENT[kind];

  let q = guard.client.from(cfg.table).select('*');
  if (cfg.filter) q = q.eq(cfg.filter.column, cfg.filter.value);

  return unwrap(await q.order(cfg.order, { ascending: cfg.order === 'sort_order' }));
}

export async function saveContent(kind, row) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  const cfg = CONTENT[kind];

  const payload = { ...(cfg.fixed ?? {}) };
  for (const f of cfg.fields) {
    const v = row[f.key];
    const blank = v === '' || v === undefined || v === null;

    if (!blank) {
      payload[f.key] = v;
    } else if (f.type === 'number') {
      // Omit rather than null. sort_order is NOT NULL DEFAULT 0, and sending
      // an explicit null overrides the default instead of falling back to it,
      // which fails the constraint on insert and wipes the value on update.
      continue;
    } else {
      // Everything else lands as null rather than an empty string, which
      // would read as real data downstream.
      payload[f.key] = null;
    }
  }
  if (cfg.imageField) payload[cfg.imageField] = row[cfg.imageField] || null;
  if (row.id == null) payload[cfg.publishField] = cfg.publishOff;

  const q =
    row.id == null
      ? guard.client.from(cfg.table).insert(payload)
      : guard.client.from(cfg.table).update(payload).eq('id', row.id);

  return unwrap(await q);
}

/** URL-safe slug from a title, so the field can fill itself. */
export const slugify = (s) =>
  (s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // strip accents left by NFD
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

export async function setPublished(kind, id, published) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  const cfg = CONTENT[kind];

  return unwrap(
    await guard.client
      .from(cfg.table)
      .update({ [cfg.publishField]: published ? cfg.publishOn : cfg.publishOff })
      .eq('id', id)
  );
}

export async function deleteContent(kind, id) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(await guard.client.from(CONTENT[kind].table).delete().eq('id', id));
}
