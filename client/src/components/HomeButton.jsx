import { Home } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function HomeButton() {
  const navigate = useNavigate();
  return <button type="button" className="home-only-button" onClick={() => navigate('/dashboard')}><Home size={16} aria-hidden="true" /> Home</button>;
}
