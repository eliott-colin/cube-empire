import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { isOnlineConfigured, supabase } from './supabase';

interface AuthCtx {
  ready: boolean;
  session: Session | null;
  username: string | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string, username: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!isOnlineConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<{ id: string; username: string } | null>(null);
  const username = session && profile?.id === session.user.id ? profile.username : null;

  useEffect(() => {
    if (!isOnlineConfigured) return;
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    const id = session.user.id;
    supabase()
      .from('profiles')
      .select('username')
      .eq('id', id)
      .single()
      .then(({ data }) => {
        if (data) setProfile({ id, username: data.username as string });
      });
  }, [session]);

  const value: AuthCtx = {
    ready,
    session,
    username,
    async signIn(email, password) {
      const { error } = await supabase().auth.signInWithPassword({ email, password });
      return error ? traduire(error.message) : null;
    },
    async signUp(email, password, name) {
      if (!/^[A-Za-z0-9_\-]{3,20}$/.test(name)) return 'Pseudo : 3 à 20 caractères (lettres, chiffres, _ ou -).';
      const { data, error } = await supabase().auth.signUp({
        email,
        password,
        options: { data: { username: name } },
      });
      if (error) return traduire(error.message);
      if (!data.session) return 'Compte créé. Confirmez votre adresse e-mail puis connectez-vous.';
      return null;
    },
    async signOut() {
      await supabase().auth.signOut();
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth hors AuthProvider');
  return v;
}

function traduire(msg: string): string {
  if (/invalid login/i.test(msg)) return 'Identifiants incorrects.';
  if (/already registered/i.test(msg)) return 'Cette adresse e-mail est déjà utilisée.';
  if (/password/i.test(msg)) return 'Mot de passe trop faible (8 caractères minimum recommandés).';
  if (/database error/i.test(msg)) return 'Ce pseudo est peut-être déjà pris.';
  return msg;
}
