import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, setToken, clearToken, getUser, setUser as storeUser } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUserState] = useState(() => getUser());
  const [loading, setLoading] = useState(true);

  const setUser = useCallback((u) => {
    setUserState(u);
    if (u) storeUser(u); else { clearToken(); }
  }, []);

  useEffect(() => {
    async function check() {
      const stored = getUser();
      if (stored) {
        try {
          const data = await api.getMe();
          setUser(data.user);
        } catch {
          setUser(null);
        }
      }
      setLoading(false);
    }
    check();
  }, [setUser]);

  const login = async (phone, otp) => {
    const data = await api.verifyOtp(phone, otp);
    setToken(data.accessToken);
    setUser(data.user);
    return data;
  };

  const logout = async () => {
    try { await api.logout(); } catch {}
    setUser(null);
    clearToken();
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, setUser, isLoggedIn: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
