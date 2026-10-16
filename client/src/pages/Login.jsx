import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Alert from '../components/Alert';
import { Spinner } from '../components/Loader';

const highlights = [
  ['◆', 'Match with teammates who share your stack and ambition.'],
  ['◇', 'Get AI-personalized project ideas in seconds.'],
  ['◈', 'Turn ideas into proposal-ready problem statements.'],
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const emailValue = form.email.trim();
  const emailState = !emailValue ? 'empty' : EMAIL_PATTERN.test(emailValue) ? 'valid' : 'invalid';

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (emailState !== 'valid') {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await login({ ...form, email: emailValue });
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-layout">
      <aside className="auth-promo">
        <div className="app-logo">
          <b>◈</b>
          <span>MENTORX</span>
        </div>

        <div className="auth-promo-body">
          <span className="pill">COLLABORATION, REIMAGINED</span>
          <h1>Your next great<br />project starts here.</h1>
          <p>Find people with the skills and ambition to turn an idea into something real.</p>

          <ul className="feature-list">
            {highlights.map(([mark, text]) => (
              <li key={text}>
                <span className="feature-mark">{mark}</span>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="auth-promo-footer">
          <div className="member-strip">
            <span>AR</span>
            <span>KS</span>
            <span>JM</span>
            <span>SS</span>
          </div>
          <p>Trusted by ambitious student builders</p>
        </div>
      </aside>

      <section className="auth-panel">
        <div className="mobile-logo"><b>◈</b> MentorX</div>

        <div className="auth-form-wrap">
          <p className="eyebrow">WELCOME BACK</p>
          <h2>Sign in to your workspace</h2>
          <p className="muted">Pick up exactly where your team left off.</p>

          <Alert error={error} />

          <form onSubmit={submit} className="auth-form" noValidate>
            <label>
              Email address
              <span className={`input-status ${emailState}`}>
                <input
                  type="email"
                  required
                  placeholder="you@example.com"
                  autoComplete="email"
                  aria-invalid={emailState === 'invalid'}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
                {emailState === 'valid' && (
                  <span className="status-icon ok" role="img" aria-label="Email looks correct">
                    <Check size={15} strokeWidth={3.5} />
                  </span>
                )}
                {emailState === 'invalid' && (
                  <span className="status-icon bad" role="img" aria-label="Email is not valid">
                    <X size={15} strokeWidth={3.5} />
                  </span>
                )}
              </span>
              {emailState === 'invalid' && (
                <small className="field-hint bad">Enter a valid email, e.g. you@example.com</small>
              )}
            </label>

            <label>
              Password
              <input
                type="password"
                required
                placeholder="Enter your password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </label>

            <button className="primary-action full" disabled={loading}>
              {loading ? <><Spinner /> Signing in…</> : 'Sign in to workspace →'}
            </button>
          </form>

          <p className="switch">New to MentorX? <Link to="/register">Create an account</Link></p>
        </div>
      </section>
    </main>
  );
}
