import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Loader from './Loader';
export default function ProtectedRoute() { const { user, loading } = useAuth(); if (loading) return <main className="auth-shell"><Loader title="Loading your workspace" text="Restoring your secure session." /></main>; return user ? <Outlet /> : <Navigate to="/login" replace />; }
