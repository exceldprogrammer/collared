import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import * as api from './adminApi.js';

const AdminContext = createContext(null);

export function AdminProvider({ children }) {
  // undefined = checking, null = logged out, { email } = logged in
  const [admin, setAdmin] = useState(undefined);

  useEffect(() => {
    let cancelled = false;
    api.getSession().then(
      (s) => !cancelled && setAdmin({ email: s.email }),
      () => !cancelled && setAdmin(null),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const s = await api.login(email, password);
    setAdmin({ email: s.email });
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setAdmin(null);
    }
  }, []);

  // Call from any admin page when the server says the session has ended.
  const sessionEnded = useCallback(() => setAdmin(null), []);

  const value = useMemo(
    () => ({ admin, login, logout, sessionEnded }),
    [admin, login, logout, sessionEnded],
  );
  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside <AdminProvider>');
  return ctx;
}

/** Wrap admin pages: shows nothing while checking, sends to login if logged out. */
export function RequireAdmin({ children }) {
  const { admin } = useAdmin();
  const location = useLocation();
  if (admin === undefined) return null;
  if (admin === null)
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  return children;
}
