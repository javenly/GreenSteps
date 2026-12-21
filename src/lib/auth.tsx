import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Profile, FootprintRow } from './types';

interface AuthCtx {
  session: Session | null;
  profile: Profile | null;
  footprint: FootprintRow | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [footprint, setFootprint] = useState<FootprintRow | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); if (!data.session) setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); if (!s) { setProfile(null); setFootprint(null); setLoading(false); } });
    return () => sub.subscription.unsubscribe();
  }, []);

  const uid = session?.user.id;

  const refresh = useCallback(async () => {
    if (!uid) return;
    const [p, f] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).single(),
      supabase.from('footprints').select('*').eq('user_id', uid).maybeSingle(),
    ]);
    if (p.data) setProfile(p.data as Profile);
    setFootprint((f.data as FootprintRow) ?? null);
    setLoading(false);
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    refresh();
    // Live updates for the signed-in user's own profile row
    const ch = supabase.channel(`me-${uid}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${uid}` },
        (payload) => setProfile(payload.new as Profile))
      .subscribe();
    // Settle last week's club prize (idempotent on the server)
    supabase.rpc('settle_week').then(() => undefined, () => undefined);
    return () => { supabase.removeChannel(ch); };
  }, [uid, refresh]);

  const signOut = useCallback(async () => { await supabase.auth.signOut(); }, []);
  const value = useMemo(() => ({ session, profile, footprint, loading, refresh, signOut }), [session, profile, footprint, loading, refresh, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
