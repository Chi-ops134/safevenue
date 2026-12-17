import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from './api.js';

// Small data-fetching hook that always exposes loading, error and empty-friendly data.
export function useFetch(url, params) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const key = url ? `${url}?${JSON.stringify(params || {})}` : null;

  const load = useCallback(async () => {
    if (!url) { setState({ data: null, loading: false, error: null }); return; }
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await api.get(url, { params });
      setState({ data: res.data, loading: false, error: null });
    } catch (err) {
      setState({ data: null, loading: false, error: errorMessage(err) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}
