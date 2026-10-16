import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Back / Home bar. AppLayout renders it once on every page except the dashboard.
export default function PageNav() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const home = user ? '/dashboard' : '/login';

  // history.state.idx is 0 on the first entry (e.g. a page opened in a new tab),
  // where navigate(-1) would go nowhere.
  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(home));

  return (
    <div className="page-nav-bar no-print">
      <div className="page-nav">
        <button type="button" className="page-nav-button" onClick={goBack}>
          <span aria-hidden="true">←</span> Back
        </button>

        <button type="button" className="page-nav-button" onClick={() => navigate(home)}>
          <span aria-hidden="true">⌂</span> Home
        </button>
      </div>
    </div>
  );
}
