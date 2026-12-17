import axios from 'axios';

// Empty string = same origin (when the frontend and API sit behind one Nginx load balancer)
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';
const TOKEN_KEY = 'safevenue_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const IS_PREVIEW = import.meta.env.VITE_PREVIEW === 'true';

export const api = axios.create({ baseURL: `${API_URL}/api`, timeout: 15000 });

// Static preview build: answer API calls in the browser from a data snapshot (see src/demo)
if (IS_PREVIEW) {
  api.defaults.adapter = async (config) => (await import('../demo/demoAdapter.js')).demoAdapter(config);
}

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && tokenStore.get()) {
      tokenStore.clear();
      window.dispatchEvent(new Event('safevenue:logout'));
    }
    return Promise.reject(err);
  },
);

export function errorMessage(err) {
  if (err?.response?.data?.error) return err.response.data.error;
  if (err?.code === 'ERR_NETWORK') return 'Cannot reach the SafeVenue server. Is the API running?';
  return err?.message || 'Something went wrong.';
}

export function fieldErrors(err) {
  const out = {};
  for (const d of err?.response?.data?.details || []) out[d.field] = d.message;
  return out;
}

export const imageUrl = (url) => {
  if (url?.startsWith('http')) return url;
  // The preview ships its images next to index.html, so use a relative path
  return IS_PREVIEW ? url.replace(/^\//, '') : `${API_URL}${url}`;
};
