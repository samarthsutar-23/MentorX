import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Alert from '../components/Alert';
import { Spinner } from '../components/Loader';

const initial = {
  name: '', email: '', password: '', confirmPassword: '',
  college: '', branch: '', graduationYear: '', skills: '', interests: '', experience: 'Beginner',
  githubUsername: '', linkedinUrl: '', googleScholarUrl: '', acceptedTerms: false,
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const steps = ['Account', 'Academic profile', 'Portfolio links', 'Agreement'];

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const change = (event) =>
    setForm({
      ...form,
      [event.target.name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value,
    });

  const emailValue = form.email.trim();
  const emailState = !emailValue ? 'empty' : EMAIL_PATTERN.test(emailValue) ? 'valid' : 'invalid';

  const input = (label, name, type = 'text', optional = false) => (
    <label key={name}>
      {label}{optional && <span> Optional</span>}
      <input name={name} type={type} required={!optional} value={form[name]} onChange={change} />
    </label>
  );

  const submit = async (event) => {
    event.preventDefault();
    if (emailState !== 'valid') return setError('Please enter a valid email address.');
    if (!form.acceptedTerms) return setError('Please accept the Terms & Conditions to continue.');
    setLoading(true);
    setError('');
    try {
      const { acceptedTerms, ...payload } = form;
      const data = await register({
        ...payload,
        email: emailValue,
        skills: form.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
        interests: form.interests.split(',').map((interest) => interest.trim()).filter(Boolean),
        graduationYear: Number(form.graduationYear),
      });
      setSuccess(data.message);
      setTimeout(() => navigate('/dashboard'), 500);
    } catch (err) {
      const details = err.response?.data?.errors;
      setError(details ? Object.values(details).join(' ') : err.response?.data?.message || 'Unable to create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-card wide">

        <aside className="register-intro">
          <div className="brand-mark">✦</div>
          <div className="brand-text">
            <div className="brand-name">MentorX</div>
            <div className="brand-tagline">PROJECTS • TEAMS • IDEAS</div>
          </div>
          <h1>Build your collaborator profile</h1>
          <p className="subtitle">Join a community where ambitious ideas become successful projects.</p>

          <ol className="register-steps">
            {steps.map((step, index) => (
              <li key={step}>
                <span className="register-step-index">{index + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </aside>

        <div className="register-form-panel">
          <Alert error={error} success={success} />

          <form onSubmit={submit} className="grid-form">

            <h3 className="form-section-title full">Account details</h3>
            {input('Full name', 'name')}
            <label>
              Email
              <span className={`input-status ${emailState}`}>
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  aria-invalid={emailState === 'invalid'}
                  value={form.email}
                  onChange={change}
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
            {input('Password', 'password', 'password')}
            {input('Confirm password', 'confirmPassword', 'password')}

            <h3 className="form-section-title full">Academic profile</h3>
            {input('College name', 'college')}
            {input('Branch', 'branch')}
            {input('Graduation year', 'graduationYear', 'number')}
            <label>
              Experience
              <select name="experience" value={form.experience} onChange={change}>
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </label>
            {input('Skills (comma-separated)', 'skills')}
            <label className="full">
              Interests (comma-separated)
              <input name="interests" value={form.interests} onChange={change} />
            </label>

            <h3 className="form-section-title full">Portfolio links</h3>
            {input('GitHub username', 'githubUsername')}
            {input('LinkedIn URL', 'linkedinUrl', 'url', true)}
            {input('Google Scholar URL', 'googleScholarUrl', 'url', true)}

            <h3 className="form-section-title full">Agreement</h3>
            <label className="terms full">
              <input name="acceptedTerms" type="checkbox" checked={form.acceptedTerms} onChange={change} />
              <span>I agree to the <Link to="/terms" target="_blank">Terms & Conditions</Link> and Privacy Policy.</span>
            </label>

            <button className="primary-action full" disabled={loading}>
              {loading ? <><Spinner /> Creating account…</> : 'Create account'}
            </button>
          </form>

          <p className="switch">Already registered? <Link to="/login">Sign in</Link></p>
        </div>

      </section>
    </main>
  );
}
