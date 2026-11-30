import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabase.js';

const AuthContext = createContext(null);

/**
 * Session + profile for the whole app.
 *
 * `role` is read from public.profiles, never from user_metadata — that field
 * is editable by the user and so cannot be trusted for authorisation. The UI
 * uses it only to decide what to render; the database enforces the real rules.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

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
    supabase
      .from('profiles')
      .select('id, email, full_name, role')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setProfile(data ?? null);
      });

    return () => {
      active = false;
    };
  }, [session?.user?.id]);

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
      loading,
      configured: isSupabaseConfigured,
    };
  }, [session, profile, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
