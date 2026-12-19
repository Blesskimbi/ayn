import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabase.js';

const AuthContext = createContext(null);

/**
 * Session + profile for the whole app.
 *
 * `role` is read from public.profiles, never from user_metadata, that field
 * is editable by the user and so cannot be trusted for authorisation. The UI
 * uses it only to decide what to render; the database enforces the real rules.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  // Bumped to re-read the profile after the account edits its own row.
  const [profileNonce, setProfileNonce] = useState(0);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session ?? null);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next ?? null);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Load the profile whenever the signed-in user changes.
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) {
      setProfile(null);
      return;
    }

    let active = true;

    (async () => {
      // community_opt_in arrives with 20261218120000_membership_tiers. If the
      // bundle reaches production before that migration is applied, naming a
      // column that does not exist fails the whole select, the profile comes
      // back null, and the account signs in with no role at all, the exact
      // breakage ensure_my_profile() was written for. So ask for it, and fall
      // back to the pre-migration column list if the database says no.
      //
      // Remove the fallback once the migration is applied everywhere.
      let { data, error } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, community_opt_in')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        ({ data } = await supabase
          .from('profiles')
          .select('id, email, full_name, role')
          .eq('id', userId)
          .maybeSingle());
      }

      if (!active) return;
      if (data) {
        setProfile(data);
        return;
      }

      // Signed in with no profile row. public.profiles is the only source of
      // truth for authorisation, so without one the account has no role at
      // all and the site half-works with nothing to explain why. This has
      // happened once in production, the on_auth_user_created trigger did
      // not fire for one signup. Repair it rather than render a broken
      // session; the RPC keys on auth.uid() and cannot set a role.
      const { data: healed } = await supabase.rpc('ensure_my_profile');
      if (active) setProfile(healed ?? null);
    })();

    return () => {
      active = false;
    };
  }, [session?.user?.id, profileNonce]);

  const value = useMemo(() => {
    const role = profile?.role ?? null;

    // These mirror the predicates in the database one for one. They decide
    // what the UI offers; the database decides what actually happens, and
    // every admin RPC re-checks its own predicate regardless of what is
    // rendered here.
    const is = (...roles) => roles.includes(role);

    return {
      session,
      user: session?.user ?? null,
      profile,
      role,
      isSuperAdmin: is('super_admin'),
      isAdmin: is('admin', 'super_admin'),
      canManageMembers: is('membership_manager', 'admin', 'super_admin'),
      canManageContent: is('content_manager', 'admin', 'super_admin'),
      isStaff: is('membership_manager', 'content_manager', 'admin', 'super_admin'),
      isMentor: is('mentor'),
      // The free general-community choice. Deliberately separate from every
      // predicate above: it is not a role and it is not membership. Whether
      // somebody is an official member is a row in public.members with a
      // verified payment, which the dashboard reads through getMyMembership().
      communityOptIn: Boolean(profile?.community_opt_in),
      loading,
      configured: isSupabaseConfigured,
      refreshProfile: () => setProfileNonce((n) => n + 1),
    };
  }, [session, profile, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
