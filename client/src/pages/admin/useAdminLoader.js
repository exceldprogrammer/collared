import { useCallback, useEffect, useState } from 'react';
import { AuthError } from '../../lib/adminApi.js';
import { useAdmin } from '../../lib/adminAuth.jsx';

/**
 * Loads admin data and handles an expired session (sends back to login).
 * Returns { data, setData, error, loading, reload }.
 */
export function useAdminLoader(loader, key) {
  const { sessionEnded } = useAdmin();
  const [state, setState] = useState({ key: null, data: undefined, error: null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loader().then(
      (data) => !cancelled && setState({ key, data, error: null }),
      (error) => {
        if (cancelled) return;
        if (error instanceof AuthError) sessionEnded();
        else setState({ key, data: undefined, error });
      },
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce]);

  // Takes the new data, or a function that makes it from the current data.
  const setData = useCallback(
    (next) => setState((s) => ({ ...s, data: typeof next === 'function' ? next(s.data) : next })),
    [],
  );
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const current = state.key === key;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : null,
    loading: !current,
    setData,
    reload,
  };
}
