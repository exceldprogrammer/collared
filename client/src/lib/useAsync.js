import { useEffect, useState } from 'react';

// Runs an async loader whenever `key` changes. Returns { data, error, loading }.
// The result remembers which key it belongs to, so a stale result is never shown.
export function useAsync(loader, key = '') {
  const [result, setResult] = useState({ key: null, data: undefined, error: null });

  useEffect(() => {
    let cancelled = false;
    loader().then(
      (data) => !cancelled && setResult({ key, data, error: null }),
      (error) => !cancelled && setResult({ key, data: undefined, error }),
    );
    return () => {
      cancelled = true;
    };
    // The loader closes over the same values that make up `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = result.key === key;
  return {
    data: current ? result.data : undefined,
    error: current ? result.error : null,
    loading: !current,
  };
}
