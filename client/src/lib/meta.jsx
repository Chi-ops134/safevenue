import { createContext, useContext } from 'react';
import { useFetch } from './useFetch.js';

const MetaContext = createContext({ meta: null, loading: true, error: null });

// Catalog data (event types, cities, add-ons, packages, labels) loaded once from /api/meta
export function MetaProvider({ children }) {
  const { data, loading, error, reload } = useFetch('/meta');
  return <MetaContext.Provider value={{ meta: data, loading, error, reload }}>{children}</MetaContext.Provider>;
}

export const useMeta = () => useContext(MetaContext);
