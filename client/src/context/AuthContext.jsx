import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { refreshSession, setAccessToken, setSessionExpiredHandler } from '../lib/api';
import { disablePush } from '../lib/push';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null, profile: null });

  const applySession = useCallback((data) => {
    setAccessToken(data.accessToken);
    setState({ status: 'authenticated', user: data.user, profile: data.profile });
  }, []);

  const clear = useCallback(() => {
    setAccessToken(null);
    setState({ status: 'anonymous', user: null, profile: null });
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(clear);
    refreshSession().then(applySession).catch(clear);
  }, [applySession, clear]);

  const login = useCallback(
    async (identifier, password) => {
      const { data } = await api.post('/auth/login', { identifier, password });
      applySession(data);
      return data;
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      await disablePush().catch(() => {}); // a shared device must not keep receiving this member's pop-ups
      await api.post('/auth/logout');
    } finally {
      clear();
    }
  }, [clear]);

  /** Re-reads account + wizard state (call after profile edits). */
  const refreshMe = useCallback(async () => {
    const { data } = await api.get('/auth/me');
    setState((s) => ({ ...s, user: data.user, profile: data.profile }));
    return data;
  }, []);

  const value = useMemo(() => ({ ...state, login, logout, applySession, refreshMe, clear }), [state, login, logout, applySession, refreshMe, clear]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
