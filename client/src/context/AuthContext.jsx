import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';
const AuthContext = createContext(null);
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null), [loading, setLoading] = useState(true);
  const refreshUser = async () => { try { const { data } = await api.get('/auth/profile'); setUser(data.user); return data.user; } catch { setUser(null); return null; } finally { setLoading(false); } };
  useEffect(() => { refreshUser(); }, []);
  const login = async (credentials) => { const { data } = await api.post('/auth/login', credentials); setUser(data.user); return data; };
  const register = async (details) => { const { data } = await api.post('/auth/register', details); setUser(data.user); return data; };
  const logout = async () => { try { await api.post('/auth/logout'); } finally { setUser(null); } };
  return <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>{children}</AuthContext.Provider>;
};
export const useAuth = () => { const value = useContext(AuthContext); if (!value) throw new Error('useAuth must be used within AuthProvider'); return value; };
