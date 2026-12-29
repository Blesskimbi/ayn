import { requireClient, supabase } from './supabase.js';

/**
 * Data access for AYN.
 *
 * Every function returns `{ data, error }`, never throws, so components can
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
 * The member directory, and the two designation views built from it.
 *
 * One call serves /members, /ambassadors and /volunteers, because they are
 * the same profiles filtered differently rather than three separate
 * directories. `designation` is null for everyone, or 'ambassador',
 * 'volunteer' or 'mentor'.
 *
 * Each row carries four booleans the card renders as badges: is_paid (the
 * 5,000 FCFA registration confirmed), is_ambassador, is_volunteer, is_mentor.
 * They are independent of each other, which is the whole point.
 *
 * Goes through list_directory_members() rather than the member_directory
 * view: the designations need members joined to volunteers on user_id, and
 * user_id is granted to nobody. See the migration for why that is a definer
 * function. `total_count` rides along on every row, so paging needs no
 * second request.
 */
export async function getMemberDirectory({
  search = '',
  country = '',
  designation = null,
  page = 0,
  perPage = 12,
} = {}) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client.rpc('list_directory_members', {
    p_search: search.trim() || null,
    p_country: country || null,
    p_designation: designation || null,
    p_limit: perPage,
    p_offset: page * perPage,
  });

  if (error) return { data: null, count: 0, error: error.message };

  const rows = data ?? [];
  return { data: rows, count: Number(rows[0]?.total_count ?? 0), error: null };
}

/**
 * Countries present in the member directory, for its filter.
 *
 * Shares the directory's own row rule by living next to it in the database,
 * so the dropdown cannot offer a country that returns nothing.
 */
export async function getMemberCountries() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client.rpc('directory_member_countries');

  if (error) return { data: null, error: error.message };
  return { data: (data ?? []).map((r) => r.country).filter(Boolean), error: null };
}

/* ------------------------------------------------------------ submissions */

/*
 * submitMembership() used to live here: an anonymous INSERT into
 * public.members straight from /join, which was free and needed no account.
 *
 * Official membership now costs a fee and has to attach to an account that
 * can come back and see where its payment stands, so the "members: public
 * may apply" policy was replaced in 20261218120000 and this function would
 * now fail for anon. Registration goes through saveMyMembership() below.
 *
 * The free path it used to serve has not disappeared; it is /signup.
 */

/**
 * submitVolunteer() lived here: an anonymous insert straight into
 * public.volunteers, for a public form no component still rendered.
 *
 * It is gone because volunteering is members-only. 20261218120000 put that
 * rule inside save_my_volunteer_profile(), and 20261218140000 put it on the
 * table, where anon no longer holds INSERT at all, so this function could
 * only ever have returned an error. Ambassador profiles are created by
 * saveMyVolunteerProfile() below, which requires a verified payment.
 */

/**
 * Contact message. Deliberately does NOT chain .select(), these tables are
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
 * rendering it directly gives a broken image, which is what the directory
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
 * an absolute URL. Only the first is resolved against the bucket, passing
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
 * to membership staff. It is NOT what the public ambassador directory shows,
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
 * dashboard, which is what sent confirmation emails to localhost:3000.
 *
 * Every origin used here must also be listed under Authentication → URL
 * Configuration → Redirect URLs, or Supabase silently redirects to Site URL.
 */
export function authRedirectTo(next = '') {
  const base = `${window.location.origin}/auth/callback`;
  return next ? `${base}?next=${encodeURIComponent(next)}` : base;
}

export async function signUp(
  email,
  password,
  fullName,
  photoPath = null,
  communityOptIn = false,
  country = ''
) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client.auth.signUp({
    email,
    password,
    options: {
      // Stored on the user record for convenience only, never read for
      // authorisation. The role in public.profiles is the source of truth.
      // photo_path rides along so the handle_new_user trigger can put it on
      // the new profile row: the account does not exist yet, so there is
      // nothing to update afterwards, and with email confirmation on there is
      // no session either. The trigger refuses a path that any other profile,
      // member or volunteer already claims, because this metadata is
      // attacker-controlled.
      // community_opt_in is the free "Join the AYN General Community" choice
      // from the end of the sign-up form. Unlike photo_path it is harmless if
      // forged: the worst a forged value does to the account making it is opt
      // it in to a public WhatsApp link. It is NOT membership, and nothing
      // downstream reads it as such.
      data: {
        full_name: fullName,
        photo_path: photoPath || null,
        community_opt_in: Boolean(communityOptIn),
        // Optional at sign-up, and the only profile detail collected there.
        // handle_new_user() copies it onto the member row the account gets,
        // which is what lets a brand-new account answer the directory's
        // country filter. Left blank it is simply absent from the card.
        country: (country || '').trim() || null,
      },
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

/* ------------------------------------------------------------- membership */

/**
 * The three tiers, and what reads each of them.
 *
 *   free account        public.profiles. Created by signing up. Carries
 *                       community_opt_in, the WhatsApp community choice.
 *   paid membership     public.members, through the functions below. Official
 *                       only once payment_status is 'verified'.
 *   volunteering        public.volunteers, which the database now refuses to
 *                       create for anyone who is not a paid member.
 *
 * Membership reads go through RPCs for the same reason the volunteer ones do:
 * `authenticated` holds no grant on user_id, email, phone or any payment
 * column, so a client select naming them fails with "permission denied for
 * table members" before RLS is ever consulted.
 */

/** The signed-in account's membership, or null if they have not registered. */
export async function getMyMembership() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client.rpc('my_membership');
  // Returns a set of at most one row: members_user_unique guarantees it.
  const row = Array.isArray(data) ? data[0] ?? null : data ?? null;
  return { data: row, error: error?.message ?? null };
}

/**
 * Create or update the caller's own membership registration.
 *
 * One call, like saveMyVolunteerProfile: whether this is a create or an
 * update is decided on the server from auth.uid(), not from component state.
 * status and every payment field are deliberately not parameters.
 */
export async function saveMyMembership(form) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client.rpc('save_my_membership', {
    p_full_name: form.fullName,
    p_email: form.email,
    p_country: form.country,
    p_phone: form.phone || null,
    p_institution: form.institution || null,
    p_field_of_study: form.fieldOfStudy || null,
    p_bio: form.bio || null,
    p_interests: form.interests ?? [],
    p_photo_path: form.photoPath || null,
    p_consent_public: Boolean(form.consentPublic),
  });

  return { data, error: error?.message ?? null };
}

/**
 * Declare a registration-fee payment, for the membership team to confirm.
 *
 * This records a claim, not money arriving. The database refuses to let this
 * path reach 'verified'; only admin_verify_member_payment can do that.
 */
export async function submitMembershipPayment(form) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client.rpc('submit_my_membership_payment', {
    p_method: form.method,
    p_reference: form.reference,
    p_amount: form.amount ?? null,
    p_currency: form.currency || null,
    p_proof_path: form.proofPath || null,
  });

  return { data, error: error?.message ?? null };
}

/**
 * Opt in or out of the general WhatsApp community. Free, and unrelated to
 * membership: this flag grants nothing and costs nothing.
 */
export async function setCommunityOptIn(optIn) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client.rpc('set_my_community_opt_in', {
    p_opt_in: Boolean(optIn),
  });

  return { data, error: error?.message ?? null };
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
 * `user_id` is not a granted column, a client cannot filter on it.
 */
/**
 * The signed-in ambassador's own profile.
 *
 * Goes through a definer function rather than selecting the table directly.
 * `authenticated` holds column-level SELECT on public.volunteers that
 * excludes email, user_id, motivation, availability and the review fields, so
 * a client select naming any of them fails with "permission denied for table
 * volunteers" - which is what made this page believe the owner had no profile
 * and insert a second one on every save. The grants are correct; the read
 * belongs behind a function.
 *
 * Returns null when the caller has no profile yet.
 */
export async function getMyVolunteerProfile() {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client.rpc('my_volunteer_profile');
  return { data: data ?? null, error: error?.message ?? null };
}

/**
 * Create or update the signed-in ambassador's profile - one call, because the
 * decision is not the browser's to make.
 *
 * The server looks the caller up by auth.uid(), updates the row if one
 * exists, claims an unowned row submitted under the same address if one does,
 * and inserts only when neither is true. An advisory lock serialises
 * concurrent saves from the same account, and unique indexes on the account
 * and on the email address make a duplicate impossible even if something
 * bypasses this path entirely.
 *
 * status, is_mentor and the review fields are not parameters: nobody approves
 * themselves by editing their own profile.
 */
export async function saveMyVolunteerProfile(form) {
  const guard = requireClient();
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await guard.client.rpc('save_my_volunteer_profile', {
    p_full_name: form.fullName,
    p_email: form.email,
    p_country: form.country,
    p_institution: form.institution || null,
    p_occupation: form.occupation || null,
    p_field_of_study: form.fieldOfStudy || null,
    p_bio: form.bio || null,
    p_skills: form.skills ?? [],
    p_interests: form.interests ?? [],
    p_links: form.links ?? {},
    p_motivation: form.motivation || null,
    p_availability: form.availability || null,
    p_photo_path: form.photoPath || null,
    p_consent_public: Boolean(form.consentPublic),
  });

  return { data, error: error?.message ?? null };
}
