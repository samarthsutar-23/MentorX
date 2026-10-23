import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Home } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function PageNav() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const home = user ? '/dashboard' : '/login';
  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(home));

  return (
    <div className="page-nav-bar no-print">
      <div className="page-nav">
        <button type="button" className="page-nav-button" onClick={goBack}><ArrowLeft size={16} aria-hidden="true" /> Back</button>
        <button type="button" className="page-nav-button" onClick={() => navigate(home)}><Home size={16} aria-hidden="true" /> Home</button>
      </div>
    </div>
  );
}
