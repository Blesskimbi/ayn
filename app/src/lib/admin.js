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
 * queries — admins hold real grants there, and RLS allows the writes.
 */

const fail = (error) => ({ data: null, error });
const unwrap = ({ data, error }) => ({ data, error: error?.message ?? null });

/* ------------------------------------------------------------------ stats */

export async function getDashboardStats() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  return unwrap(await guard.client.rpc('admin_dashboard_stats'));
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
    fields: [
      { key: 'title', label: 'Title', required: true },
      { key: 'slug', label: 'Slug', required: true },
      { key: 'summary', label: 'Summary', type: 'textarea' },
      { key: 'location', label: 'Location' },
      { key: 'starts_at', label: 'Starts at', type: 'datetime-local' },
    ],
  },
  posts: {
    table: 'posts',
    label: 'Blog posts',
    publishField: 'status',
    publishOn: 'published',
    publishOff: 'draft',
    order: 'created_at',
    fields: [
      { key: 'title', label: 'Title', required: true },
      { key: 'slug', label: 'Slug', required: true },
      { key: 'excerpt', label: 'Excerpt', type: 'textarea' },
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
      { key: 'video_url', label: 'Video URL' },
    ],
  },
  leadership: {
    table: 'leadership',
    label: 'Leadership',
    publishField: 'is_published',
    publishOn: true,
    publishOff: false,
    order: 'sort_order',
    fields: [
      { key: 'full_name', label: 'Name', required: true },
      { key: 'role_title', label: 'Role', required: true },
      { key: 'country', label: 'Country' },
      { key: 'bio', label: 'Bio', type: 'textarea' },
      { key: 'initials', label: 'Initials' },
      { key: 'sort_order', label: 'Sort order', type: 'number' },
    ],
  },
};

export async function listContent(kind) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  const cfg = CONTENT[kind];

  return unwrap(
    await guard.client
      .from(cfg.table)
      .select('*')
      .order(cfg.order, { ascending: cfg.order === 'sort_order' })
  );
}

export async function saveContent(kind, row) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);
  const cfg = CONTENT[kind];

  // Blank optional fields should land as null, not empty string.
  const payload = {};
  for (const f of cfg.fields) {
    const v = row[f.key];
    payload[f.key] = v === '' || v === undefined ? null : v;
  }
  if (row.id == null) payload[cfg.publishField] = cfg.publishOff;

  const q =
    row.id == null
      ? guard.client.from(cfg.table).insert(payload)
      : guard.client.from(cfg.table).update(payload).eq('id', row.id);

  return unwrap(await q);
}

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
