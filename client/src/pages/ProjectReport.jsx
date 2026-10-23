import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import api from '../services/api';
import RecommendationReport from '../components/RecommendationReport';
import Loader from '../components/Loader';

export default function ProjectReport() {
  const { ideaId } = useParams();
  const { state } = useLocation();
  const [idea, setIdea] = useState(state?.idea || null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!state?.idea && ideaId !== 'new');
  useEffect(() => {
    if (ideaId === 'new' || state?.idea) return;
    api.get('/ai/project-ideas/saved').then(({ data }) => {
      const saved = data.ideas.find((item) => item._id === ideaId);
      if (saved) setIdea(saved); else setError('This saved idea could not be found.');
    }).catch(() => setError('Unable to load this saved idea.')).finally(() => setLoading(false));
  }, [ideaId, state]);
  if (error) return <main className="report-page"><p>{error}</p><Link to="/dashboard">Return to dashboard</Link></main>;
  if (loading || !idea) return <main className="report-page"><Loader title="Loading project evaluation" text="Preparing your recommendation report." /></main>;
  return <main className="report-page"><RecommendationReport idea={idea} /></main>;
}
