import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import adminApi, { refreshAdminSession, setAdminExpiredHandler, setAdminToken } from '../lib/adminApi';

const AdminAuthContext = createContext(null);

export function AdminAuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', admin: null });

  const apply = useCallback((data) => {
    setAdminToken(data.accessToken);
    setState({ status: 'authenticated', admin: data.admin });
  }, []);
  const clear = useCallback(() => {
    setAdminToken(null);
    setState({ status: 'anonymous', admin: null });
  }, []);

  useEffect(() => {
    setAdminExpiredHandler(clear);
    refreshAdminSession().then(apply).catch(clear);
  }, [apply, clear]);

  const login = useCallback(
    async (email, password) => {
      const { data } = await adminApi.post('/auth/login', { email, password });
      apply(data);
      return data;
    },
    [apply]
  );
  const logout = useCallback(async () => {
    try {
      await adminApi.post('/auth/logout');
    } finally {
      clear();
    }
  }, [clear]);

  const can = useCallback((permission) => Boolean(state.admin?.permissions?.includes(permission)), [state.admin]);

  const value = useMemo(() => ({ ...state, login, logout, apply, can }), [state, login, logout, apply, can]);
  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export const useAdmin = () => useContext(AdminAuthContext);
