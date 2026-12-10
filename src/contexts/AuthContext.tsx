import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { resetStorage } from '@/lib/storage';
import type { Session } from '@supabase/supabase-js';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'user';
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

async function loadProfile(session: Session | null): Promise<AuthUser | null> {
  if (!session?.user) return null;
  const uid = session.user.id;
  const email = session.user.email ?? '';
  // Query profile + role in parallel; tolerate failures (e.g. trigger lag)
  const [{ data: profile }, { data: roleRow }] = await Promise.all([
    supabase.from('profiles').select('username').eq('id', uid).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', uid).order('role').limit(1).maybeSingle(),
  ]);
  const isAdmin = !!(await supabase.rpc('has_role', { _user_id: uid, _role: 'admin' })).data;
  return {
    id: uid,
    email,
    username: profile?.username ?? email.split('@')[0],
    role: isAdmin ? 'admin' : (roleRow?.role as 'admin' | 'user') ?? 'user',
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Set up listener FIRST, then check for existing session
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer Supabase calls to avoid deadlocks inside callback
      setTimeout(() => {
        loadProfile(session).then((u) => {
          setUser(u);
          setLoading(false);
          if (!u) resetStorage();
        });
      }, 0);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      loadProfile(session).then((u) => {
        setUser(u);
        setLoading(false);
      });
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const login = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { success: false, error: error.message };
    return { success: true };
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    resetStorage();
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isAdmin: user?.role === 'admin' }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
