import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, supabaseEnabled } from '../lib/storage/supabase';

// Auth is only active when Supabase is configured. Otherwise the app runs in
// "device mode": data lives only in this browser's IndexedDB.

interface AuthState {
  enabled: boolean;
  ready: boolean;
  session: Session | null;
  /** user chose to keep using the app without an account on this device */
  deviceMode: boolean;
  useDeviceMode: () => void;
  leaveDeviceMode: () => void;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState>(null as unknown as AuthState);
const DEVICE_KEY = 'rc:device-mode';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabaseEnabled);
  const [deviceMode, setDeviceMode] = useState(() => !supabaseEnabled || localStorage.getItem(DEVICE_KEY) === '1');

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const value: AuthState = {
    enabled: supabaseEnabled,
    ready,
    session,
    deviceMode: !session && deviceMode,
    useDeviceMode: () => { localStorage.setItem(DEVICE_KEY, '1'); setDeviceMode(true); },
    leaveDeviceMode: () => { localStorage.removeItem(DEVICE_KEY); setDeviceMode(false); },
    signOut: async () => { await supabase?.auth.signOut(); setSession(null); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
