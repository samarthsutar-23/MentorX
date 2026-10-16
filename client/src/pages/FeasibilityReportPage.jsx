import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import Alert from '../components/Alert';
import FeasibilityReport from '../components/FeasibilityReport';
import Loader from '../components/Loader';
import { REPORT_PATH, readPreview, removePreview } from '../utils/feasibilityPreview';

// Opens in its own browser tab. `:id` is either a saved analysis id or a `preview-…` key.
export default function FeasibilityReportPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isPreview = id.startsWith('preview-');
  const [analysis, setAnalysis] = useState(null);
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(!isPreview);
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    if (isPreview) {
      const preview = readPreview(id);
      if (!preview) { setMissing(true); setLoading(false); return; }
      setAnalysis({ ...preview.analysis, projectSnapshot: preview.project });
      setPayload(preview.payload);
      setMissing(false); setLoading(false);
      return;
    }
    setLoading(true);
    api.get(`/feasibility-analyses/${id}`)
      .then(({ data }) => { setAnalysis(data.analysis); setMissing(false); })
      .catch((err) => { setMissing(true); setError(err.response?.data?.message || 'Could not load this feasibility report.'); })
      .finally(() => setLoading(false));
  }, [id, isPreview]);

  useEffect(() => {
    document.title = analysis?.projectSnapshot?.title ? `Feasibility report · ${analysis.projectSnapshot.title}` : 'Feasibility report';
  }, [analysis]);

  const save = async () => {
    setSaving(true); setError('');
    try {
      const { data } = await api.post('/feasibility-analyses', payload);
      removePreview(id);
      navigate(`${REPORT_PATH}/${data.analysis._id}`, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save this analysis.');
    } finally {
      setSaving(false);
    }
  };

  const title = analysis?.projectSnapshot?.title;

  if (loading) {
    return (
      <main className="mentor-page feasibility-page feasibility-report-page report-loading-screen">
        <Loader title="Loading feasibility report" text="Fetching your analysis." />
      </main>
    );
  }

  return (
    <main className="mentor-page feasibility-page feasibility-report-page">
      <header className="mentor-hero">
        <div>
          <p className="eyebrow">AI PROJECT MENTOR · FEASIBILITY REPORT</p>
          <h1>{title || 'Feasibility report'}</h1>
          {analysis && <p>{isPreview ? 'This report is not saved yet. Save it to keep it in your feasibility history.' : `Saved on ${new Date(analysis.createdAt).toLocaleDateString()}.`}</p>}
        </div>
        <div className="mentor-header-tools">
          <Link to="/project-mentor/feasibility" className="text-button">← New analysis</Link>
        </div>
      </header>

      <Alert error={error} />

      <section className="results-pane feasibility-results">
        {loading ? (
          <Loader title="Loading feasibility report" text="Fetching your saved analysis." />
        ) : missing ? (
          <div className="empty-mentor">
            <div>◈</div>
            <h2>{isPreview ? 'This report is no longer available' : 'Report not found'}</h2>
            <p>{isPreview ? 'Unsaved reports are only kept briefly in this browser. Run the analysis again to generate a new one.' : 'It may have been deleted.'}</p>
            <Link to="/project-mentor/feasibility" className="primary-action">Go to feasibility analysis</Link>
          </div>
        ) : (
          <FeasibilityReport analysis={analysis} onSave={isPreview ? save : undefined} saving={saving} />
        )}
      </section>
    </main>
  );
}
