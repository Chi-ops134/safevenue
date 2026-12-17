import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, tokenStore } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  // True right after a deliberate logout, so protected pages send you home instead of to the login page
  const [loggedOut, setLoggedOut] = useState(false);

  useEffect(() => {
    if (!tokenStore.get()) { setReady(true); return; }
    api.get('/auth/me')
      .then((res) => setUser(res.data.user))
      .catch(() => tokenStore.clear())
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener('safevenue:logout', onLogout);
    return () => window.removeEventListener('safevenue:logout', onLogout);
  }, []);

  const finish = (data) => { tokenStore.set(data.token); setUser(data.user); setLoggedOut(false); return data.user; };
  const login = useCallback(async (email, password) => finish((await api.post('/auth/login', { email, password })).data), []);
  const register = useCallback(async (payload) => finish((await api.post('/auth/register', payload)).data), []);
  const logout = useCallback(() => { tokenStore.clear(); setLoggedOut(true); setUser(null); }, []);

  return <AuthContext.Provider value={{ user, ready, loggedOut, login, register, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

export const homeFor = (role) => ({ owner: '/owner', admin: '/admin', customer: '/dashboard' }[role] || '/');
