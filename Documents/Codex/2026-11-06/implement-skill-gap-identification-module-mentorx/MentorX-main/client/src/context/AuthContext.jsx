import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { getApiErrorMessage } from '../services/apiErrors';
const AuthContext = createContext(null);
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null), [loading, setLoading] = useState(true), [connectionError, setConnectionError] = useState('');
  const refreshUser = async () => { try { const { data } = await api.get('/auth/profile'); setUser(data.user); setConnectionError(''); return data.user; } catch (error) { setUser(null); setConnectionError(error.response?.status === 401 ? '' : getApiErrorMessage(error, 'Could not restore your MentorX session.')); return null; } finally { setLoading(false); } };
  useEffect(() => { refreshUser(); }, []);
  const login = async (credentials) => { const { data } = await api.post('/auth/login', credentials); setUser(data.user); setConnectionError(''); return data; };
  const register = async (details) => { const { data } = await api.post('/auth/register', details); setUser(data.user); setConnectionError(''); return data; };
  const logout = async () => { try { await api.post('/auth/logout'); } finally { setUser(null); } };
  return <AuthContext.Provider value={{ user, loading, connectionError, login, register, logout, refreshUser }}>{children}</AuthContext.Provider>;
};
export const useAuth = () => { const value = useContext(AuthContext); if (!value) throw new Error('useAuth must be used within AuthProvider'); return value; };
