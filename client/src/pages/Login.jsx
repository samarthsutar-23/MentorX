import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Alert from '../components/Alert';

export default function Login() {
  const { login } = useAuth(); const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' }); const [error, setError] = useState(''); const [loading, setLoading] = useState(false);
  const submit = async (event) => { event.preventDefault(); setError(''); setLoading(true); try { await login(form); navigate('/dashboard'); } catch (err) { setError(err.response?.data?.message || 'Unable to sign in.'); } finally { setLoading(false); } };
  return <main className="auth-layout"><aside className="auth-promo"><div className="app-logo">
  <b>◈</b>
  <span>MENTORX</span>
</div><div><span className="pill">COLLABORATION, REIMAGINED</span><h1>Your next great<br/>project starts here.</h1><p>Find people with the skills and ambition to turn an idea into something real.</p></div><div className="member-strip"><span>AR</span><span>KS</span><span>JM</span><span>SS</span>
<p>Build smarter projects</p></div></aside><section className="auth-panel"><div className="mobile-logo"><b>◈</b> ProjectPulse</div><div className="auth-form-wrap"><p className="eyebrow">WELCOME BACK</p><h2>Sign in to your workspace</h2><p className="muted">Pick up exactly where your team left off.</p><Alert error={error}/><form onSubmit={submit}><label>Email address<input type="email" required placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}/></label><label>Password<input type="password" required placeholder="Enter your password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}/></label><button disabled={loading}>{loading ? 'Signing in...' : 'Sign in to workspace →'}</button></form><p className="switch">New to MentorX? <Link to="/register">Create an account</Link></p></div></section></main>;
}
