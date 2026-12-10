import { requireClient, supabase } from './supabase.js';

/**
 * Data access for AYN.
 *
 * Every function returns `{ data, error }` — never throws — so components can
 * render a real error state instead of a blank screen. None of these bypass
 * RLS: the policies in supabase/migrations decide what each caller may see.
 */

const fail = (error) => ({ data: null, error });

/* ------------------------------------------------------------ public reads */

/**
 * Published leadership or ambassadors. They share a table and a publication
 * workflow and are separated by `kind`.
 */
export async function getLeadership({ kind = 'leadership' } = {}) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client
    .from('leadership')
    .select('id, full_name, role_title, country, bio, photo_path, initials, kind, responsibilities')
    .eq('is_published', true)
    .eq('kind', kind)
    .order('sort_order', { ascending: true });

  return { data, error: error?.message ?? null };
}

export async function getEvents({ limit = 6 } = {}) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client
    .from('events')
    .select('id, title, slug, summary, image_path, location, starts_at')
    .eq('status', 'published')
    .order('starts_at', { ascending: true })
    .limit(limit);

  return { data, error: error?.message ?? null };
}

export async function getPosts({ limit = 3 } = {}) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client
    .from('posts')
    .select('id, title, slug, excerpt, image_path, category, published_at')
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .limit(limit);

  return { data, error: error?.message ?? null };
}

/**
 * One page of published posts, newest first, optionally filtered by category.
 *
 * `body` is deliberately not selected: the index only needs the excerpt, and
 * ten cornerstone articles' worth of body text is a lot of bytes to send to a
 * phone that is going to render three cards.
 */
export async function getPostsPage({ page = 0, perPage = 9, category = '' } = {}) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  let query = guard.client
    .from('posts')
    .select('id, title, slug, excerpt, image_path, category, published_at', { count: 'exact' })
    .eq('status', 'published');

  if (category) query = query.eq('category', category);

  const from = page * perPage;
  const { data, error, count } = await query
    .order('published_at', { ascending: false })
    .range(from, from + perPage - 1);

  return { data, count, error: error?.message ?? null };
}

/** Distinct categories across published posts, for the index filter. */
export async function getPostCategories() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client
    .from('posts')
    .select('category')
    .eq('status', 'published')
    .not('category', 'is', null);

  if (error) return fail(error.message);
  return { data: [...new Set((data ?? []).map((r) => r.category).filter(Boolean))].sort(), error: null };
}

/**
 * A single published article by slug, with its body.
 *
 * maybeSingle, not single: a slug that does not exist is a 404 page, not an
 * error state. RLS already restricts anon to status = 'published', and the
 * filter is repeated here so a draft never renders even if a policy changes.
 */
export async function getPostBySlug(slug) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client
    .from('posts')
    .select('id, title, slug, excerpt, body, image_path, category, published_at, updated_at')
    .eq('status', 'published')
    .eq('slug', slug)
    .maybeSingle();

  return { data, error: error?.message ?? null };
}

/**
 * Further reading for the foot of an article: same category first, and if
 * that is thin, the most recent posts instead. Never returns the article the
 * reader is already on.
 */
export async function getRelatedPosts({ slug, category, limit = 3 } = {}) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const base = () =>
    guard.client
      .from('posts')
      .select('id, title, slug, excerpt, image_path, category, published_at')
      .eq('status', 'published')
      .neq('slug', slug ?? '')
      .order('published_at', { ascending: false });

  if (category) {
    const { data, error } = await base().eq('category', category).limit(limit);
    if (error) return fail(error.message);
    if ((data ?? []).length >= limit) return { data, error: null };

    // Top up with recent posts, skipping anything already chosen.
    const have = new Set((data ?? []).map((p) => p.slug));
    const { data: recent } = await base().limit(limit + have.size + 1);
    const merged = [...(data ?? [])];
    for (const p of recent ?? []) {
      if (merged.length >= limit) break;
      if (!have.has(p.slug)) merged.push(p);
    }
    return { data: merged, error: null };
  }

  const { data, error } = await base().limit(limit);
  return { data, error: error?.message ?? null };
}

export async function getTestimonials() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client
    .from('testimonials')
    .select('id, author_name, author_role, quote, media_type, video_url, rating')
    .eq('is_published', true)
    .order('sort_order', { ascending: true });

  return { data, error: error?.message ?? null };
}

/**
 * Public member directory. Reads the view, which exposes only consented
 * columns, with keyset-friendly ordering and a server-side range for paging.
 */
export async function getMemberDirectory({ search = '', country = '', page = 0, perPage = 12 } = {}) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  let query = guard.client
    .from('member_directory')
    .select('id, full_name, country, field_of_study, bio, photo_path', { count: 'exact' });

  if (search.trim()) {
    const term = `%${search.trim()}%`;
    query = query.or(`full_name.ilike.${term},field_of_study.ilike.${term}`);
  }
  if (country) query = query.eq('country', country);

  const from = page * perPage;
  const { data, error, count } = await query
    .order('full_name', { ascending: true })
    .range(from, from + perPage - 1);

  return { data, count, error: error?.message ?? null };
}

/* ------------------------------------------------------------ submissions */

/**
 * Membership application. Always lands as `pending`; RLS enforces that too.
 *
 * No .select() here either, for a subtler reason than contact_messages: anon
 * does hold a column grant on members, but the SELECT policy only matches
 * `status = 'approved' and consent_public`. A row that has just been inserted
 * is pending, so RETURNING matches zero rows and .single() fails — the
 * application is saved and the caller still sees an error.
 */
export async function submitMembership(form) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { error } = await guard.client
    .from('members')
    .insert({
      full_name: form.fullName,
      email: form.email,
      country: form.country,
      phone: form.phone || null,
      photo_path: form.photoPath || null,
      institution: form.institution || null,
      field_of_study: form.fieldOfStudy || null,
      bio: form.bio || null,
      interests: form.interests ?? [],
      consent_public: Boolean(form.consentPublic),
      status: 'pending',
    });

  return { data: null, error: error?.message ?? null };
}

/** Same RETURNING caveat as submitMembership — see the note there. */
export async function submitVolunteer(form) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { error } = await guard.client
    .from('volunteers')
    .insert({
      full_name: form.fullName,
      email: form.email,
      country: form.country,
      photo_path: form.photoPath || null,
      skills: form.skills ?? [],
      interests: form.interests ?? [],
      motivation: form.motivation || null,
      availability: form.availability || null,
      status: 'pending',
    });

  return { data: null, error: error?.message ?? null };
}

/**
 * Contact message. Deliberately does NOT chain .select() — these tables are
 * write-only for the public, so anon holds INSERT but no SELECT. Asking for
 * the inserted row back adds a RETURNING clause, which needs SELECT, and the
 * whole statement fails with "permission denied for table contact_messages"
 * even though the insert itself is allowed.
 */
export async function submitContact(form) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { error } = await guard.client.from('contact_messages').insert({
    name: form.name,
    email: form.email,
    country: form.country || null,
    subject: form.subject || null,
    message: form.message,
    handled: false,
  });

  return { data: null, error: error?.message ?? null };
}

/* ---------------------------------------------------------------- uploads */

/**
 * Applicant photo upload. The bucket is private; admins read it and the
 * directory serves approved photos through signed URLs.
 */
export async function uploadApplicantPhoto(file) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const path = `${crypto.randomUUID()}.${ext}`;

  const { error } = await guard.client.storage
    .from('member-photos')
    .upload(path, file, { cacheControl: '3600', upsert: false });

  return { data: error ? null : { path }, error: error?.message ?? null };
}

/** Signed URL for a private object. Expires; do not cache the result long. */
export async function signedPhotoUrl(path, expiresIn = 3600) {
  const guard = requireClient();
  if (!guard.ok || !path) return fail(guard.ok ? 'No path' : guard.error);

  const { data, error } = await guard.client.storage
    .from('member-photos')
    .createSignedUrl(path, expiresIn);

  return { data: data?.signedUrl ?? null, error: error?.message ?? null };
}

/**
 * Turn a page of directory rows into `{ photo_path: displayable-url }`.
 *
 * member-photos is a private bucket, so a stored key is not a URL and
 * rendering it directly gives a broken image — which is what the directory
 * was doing. It only looked right because seeded rows hold app-relative
 * paths like /img/volunteers/x.svg rather than storage keys.
 *
 * App-relative and absolute paths pass through; real keys are signed in one
 * batch rather than one request per card. Signing succeeds only for objects
 * the storage policy admits, so an unapproved photo resolves to null and the
 * card falls back to its monogram.
 */
export async function resolvePhotoUrls(paths, expiresIn = 3600) {
  const unique = [...new Set((paths ?? []).filter(Boolean))];
  const map = {};

  const keys = [];
  for (const p of unique) {
    if (/^https?:\/\//i.test(p) || p.startsWith('/')) map[p] = p;
    else keys.push(p);
  }

  const guard = requireClient();
  if (!guard.ok || keys.length === 0) return map;

  const { data } = await guard.client.storage
    .from('member-photos')
    .createSignedUrls(keys, expiresIn);

  for (const row of data ?? []) {
    if (row.signedUrl && !row.error) map[row.path] = row.signedUrl;
  }
  return map;
}

/**
 * Resolve an image reference for display. The public-media bucket needs no
 * signing, so this is a plain URL build.
 *
 * Three shapes reach this: a bare storage key from an admin upload, an
 * app-relative path like /img/… for artwork that ships with the bundle, and
 * an absolute URL. Only the first is resolved against the bucket — passing
 * the other two through means seeded content keeps its imagery without
 * every file having to be re-uploaded to storage first.
 */
export function publicMediaUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path) || path.startsWith('/')) return path;
  if (!supabase) return null;
  return supabase.storage.from('public-media').getPublicUrl(path).data.publicUrl;
}

/* ------------------------------------------------------------------- auth */

export async function signIn(email, password) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client.auth.signInWithPassword({ email, password });
  return { data, error: error?.message ?? null };
}

/**
 * The signed-in account's own avatar path.
 *
 * public.profiles.photo_path is the account picture: private to its owner and
 * to membership staff. It is NOT what the public ambassador directory shows —
 * that is volunteers.photo_path on an approved, consented profile, which the
 * review workflow governs and this function cannot touch.
 */
export async function getMyAvatarPath() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client
    .from('profiles')
    .select('photo_path')
    .maybeSingle();

  return { data: data?.photo_path ?? null, error: error?.message ?? null };
}

/** Update it. The "profiles: owner updates own" policy pins this to auth.uid(). */
export async function updateMyAvatarPath(photoPath) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data: who } = await guard.client.auth.getUser();
  const id = who?.user?.id;
  if (!id) return fail('Not signed in.');

  const { error } = await guard.client
    .from('profiles')
    .update({ photo_path: photoPath || null })
    .eq('id', id);

  return { data: null, error: error?.message ?? null };
}

/**
 * Where Supabase should send the user after they click a link in an email.
 *
 * Built from the live origin rather than a build-time constant, so the same
 * bundle works on localhost, on Vercel preview deployments and in production.
 * Without this, Supabase falls back to the project's Site URL in the
 * dashboard — which is what sent confirmation emails to localhost:3000.
 *
 * Every origin used here must also be listed under Authentication → URL
 * Configuration → Redirect URLs, or Supabase silently redirects to Site URL.
 */
export function authRedirectTo(next = '') {
  const base = `${window.location.origin}/auth/callback`;
  return next ? `${base}?next=${encodeURIComponent(next)}` : base;
}

export async function signUp(email, password, fullName, photoPath = null) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client.auth.signUp({
    email,
    password,
    options: {
      // Stored on the user record for convenience only — never read for
      // authorisation. The role in public.profiles is the source of truth.
      // photo_path rides along so the handle_new_user trigger can put it on
      // the new profile row: the account does not exist yet, so there is
      // nothing to update afterwards, and with email confirmation on there is
      // no session either. The trigger refuses a path that any other profile,
      // member or volunteer already claims, because this metadata is
      // attacker-controlled.
      data: { full_name: fullName, photo_path: photoPath || null },
      emailRedirectTo: authRedirectTo('/profile'),
    },
  });
  return { data, error: error?.message ?? null };
}

/** Re-send the confirmation email, for a link that expired or never arrived. */
export async function resendConfirmation(email) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { error } = await guard.client.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: authRedirectTo('/profile') },
  });
  return { data: null, error: error?.message ?? null };
}

/** Step 1 of password reset: email a recovery link. */
export async function requestPasswordReset(email) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { error } = await guard.client.auth.resetPasswordForEmail(email, {
    redirectTo: authRedirectTo('/update-password'),
  });
  return { data: null, error: error?.message ?? null };
}

/** Step 2: runs once the recovery link has established a session. */
export async function updatePassword(password) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { error } = await guard.client.auth.updateUser({ password });
  return { data: null, error: error?.message ?? null };
}

export async function signOut() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { error } = await guard.client.auth.signOut();
  return { data: null, error: error?.message ?? null };
}

/**
 * Current user plus their authorisation role, read from public.profiles.
 * Deliberately not from user_metadata, which the user can edit themselves.
 */
/**
 * The signed-in account's role, read straight from public.profiles.
 *
 * SignIn needs the role the moment the password check passes, before
 * AuthProvider has had a chance to load the profile, so it asks here rather
 * than waiting on the context.
 */
export async function getMyRole() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data: auth } = await guard.client.auth.getUser();
  const id = auth?.user?.id;
  if (!id) return { data: null, error: null };

  const { data, error } = await guard.client
    .from('profiles')
    .select('role')
    .eq('id', id)
    .maybeSingle();

  return { data: data?.role ?? null, error: error?.message ?? null };
}

/**
 * Rename yourself. The "profiles: owner updates own" policy allows the write
 * and the profiles_guard_role trigger refuses any role change that rides
 * along with it, so this cannot escalate a staff account.
 */
export async function updateMyProfileName(fullName) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data: auth } = await guard.client.auth.getUser();
  const id = auth?.user?.id;
  if (!id) return fail('You are not signed in.');

  const { data, error } = await guard.client
    .from('profiles')
    .update({ full_name: fullName })
    .eq('id', id)
    .select('id, email, full_name, role')
    .maybeSingle();

  return { data, error: error?.message ?? null };
}

export async function getCurrentUser() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data: userData, error: userError } = await guard.client.auth.getUser();
  if (userError || !userData?.user) return { data: null, error: userError?.message ?? null };

  const { data: profile, error: profileError } = await guard.client
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', userData.user.id)
    .single();

  if (profileError) return { data: null, error: profileError.message };

  return {
    data: { ...userData.user, profile, isAdmin: profile?.role === 'admin' },
    error: null,
  };
}

/* ------------------------------------------------------- volunteer profiles */

/** Public volunteer directory, with server-side filtering and paging. */
export async function getVolunteers({ search = '', country = '', mentorsOnly = false, page = 0, perPage = 12 } = {}) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  let query = guard.client
    .from('volunteer_directory')
    .select(
      'id, full_name, country, institution, occupation, field_of_study, bio, skills, interests, links, photo_path, is_mentor',
      { count: 'exact' }
    );

  if (search.trim()) {
    const term = `%${search.trim()}%`;
    query = query.or(
      `full_name.ilike.${term},field_of_study.ilike.${term},institution.ilike.${term},occupation.ilike.${term}`
    );
  }
  if (country) query = query.eq('country', country);
  if (mentorsOnly) query = query.eq('is_mentor', true);

  const from = page * perPage;
  const { data, error, count } = await query
    .order('is_mentor', { ascending: false })
    .order('full_name', { ascending: true })
    .range(from, from + perPage - 1);

  return { data, count, error: error?.message ?? null };
}

/** Distinct countries present in the directory, for the filter control. */
export async function getVolunteerCountries() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client
    .from('volunteer_directory')
    .select('country')
    .order('country', { ascending: true });

  if (error) return { data: null, error: error.message };
  return { data: [...new Set((data ?? []).map((r) => r.country).filter(Boolean))], error: null };
}

export async function getVolunteer(id) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client
    .from('volunteer_directory')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  return { data, error: error?.message ?? null };
}

/**
 * The signed-in user's own volunteer profile. Goes through the RPC because
 * `user_id` is not a granted column — a client cannot filter on it.
 */
/**
 * The signed-in ambassador's own application row.
 *
 * Reads the table directly rather than through my_volunteer_application().
 * That RPC returns twelve columns and the profile form edits nineteen, so
 * institution, occupation, field of study, bio, links, consent and the photo
 * all came back undefined — the form reset them to blank on every reload and
 * the next save wrote those blanks back over good data.
 *
 * The "volunteers: applicant reads own" policy already restricts this to
 * `auth.uid() = user_id`, so nothing here widens what anyone can see.
 */
export async function getMyVolunteerProfile() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client
    .from('volunteers')
    .select(
      'id, full_name, email, country, institution, occupation, field_of_study, bio, '
      + 'skills, interests, links, motivation, availability, photo_path, consent_public, '
      + 'is_mentor, status, review_note, reviewed_at, created_at'
    )
    .order('created_at', { ascending: false })
    .limit(1);

  return { data: data?.[0] ?? null, error: error?.message ?? null };
}

/** Create the profile on first save; status is forced to pending by RLS. */
export async function createMyVolunteerProfile(form, userId) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client
    .from('volunteers')
    .insert({
      user_id: userId,
      full_name: form.fullName,
      email: form.email,
      country: form.country,
      institution: form.institution || null,
      occupation: form.occupation || null,
      field_of_study: form.fieldOfStudy || null,
      bio: form.bio || null,
      skills: form.skills ?? [],
      interests: form.interests ?? [],
      links: form.links ?? {},
      motivation: form.motivation || null,
      availability: form.availability || null,
      photo_path: form.photoPath || null,
      consent_public: Boolean(form.consentPublic),
      status: 'pending',
      is_mentor: false,
    })
    .select('id')
    .single();

  return { data, error: error?.message ?? null };
}

/**
 * Update own profile. status and is_mentor are deliberately absent — the
 * database trigger rejects any attempt to change them from a non-admin.
 */
export async function updateMyVolunteerProfile(id, form) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { error } = await guard.client
    .from('volunteers')
    .update({
      full_name: form.fullName,
      country: form.country,
      institution: form.institution || null,
      occupation: form.occupation || null,
      field_of_study: form.fieldOfStudy || null,
      bio: form.bio || null,
      skills: form.skills ?? [],
      interests: form.interests ?? [],
      links: form.links ?? {},
      motivation: form.motivation || null,
      availability: form.availability || null,
      photo_path: form.photoPath || null,
      consent_public: Boolean(form.consentPublic),
    })
    .eq('id', id);

  return { data: null, error: error?.message ?? null };
}
