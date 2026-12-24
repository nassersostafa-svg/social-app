import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api, getToken, setToken, type ProfilePayload, type User } from './api';

type AuthValue = {
  user: User | null;
  profile: ProfilePayload | null;
  ready: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
  reloadProfile: () => Promise<ProfilePayload>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfilePayload | null>(null);
  const [ready, setReady] = useState(false);

  const loadProfile = useCallback(async () => {
    const result = await api.profile();
    setProfile(result.date);
    setUser(result.date.user);
    return result.date;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!getToken()) {
        setReady(true);
        return;
      }
      try {
        await loadProfile();
      } catch {
        setToken(null);
      } finally {
        if (!cancelled) setReady(true);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await api.login(email, password);
    setToken(result.data.credentials.access_token);
    await loadProfile();
  }, [loadProfile]);

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
    setProfile(null);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ user, profile, ready, signIn, signOut, reloadProfile: loadProfile }),
    [user, profile, ready, signIn, signOut, loadProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = (): AuthValue => {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
};
