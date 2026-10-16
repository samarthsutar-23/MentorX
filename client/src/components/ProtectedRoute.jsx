import { Navigate, Outlet } from 'react-router-dom';
import Loader from './Loader';
import { useAuth } from '../context/AuthContext';
export default function ProtectedRoute() { const { user, loading } = useAuth(); if (loading) return <div className="centered"><Loader title="Loading your workspace" /></div>; return user ? <Outlet /> : <Navigate to="/login" replace />; }
