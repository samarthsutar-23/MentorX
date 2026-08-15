import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Alert from '../components/Alert';

const initial = { name: '', email: '', password: '', confirmPassword: '', college: '', branch: '', graduationYear: '', skills: '', interests: '', experience: 'Beginner', githubUsername: '', linkedinUrl: '', googleScholarUrl: '', acceptedTerms: false };

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });
  const input = (label, name, type = 'text', optional = false) => <label>{label}<input name={name} type={type} required={!optional} value={form[name]} onChange={change} /></label>;

  const submit = async (event) => {
    event.preventDefault();
    if (!form.acceptedTerms) return setError('Please accept the Terms & Conditions to continue.');
    setLoading(true); setError('');
    try {
      const { acceptedTerms, ...payload } = form;
      const data = await register({ ...payload, skills: form.skills.split(',').map((skill) => skill.trim()).filter(Boolean), interests: form.interests.split(',').map((interest) => interest.trim()).filter(Boolean), graduationYear: Number(form.graduationYear) });
      setSuccess(data.message); setTimeout(() => navigate('/dashboard'), 500);
    } catch (err) {
      const details = err.response?.data?.errors;
      setError(details ? Object.values(details).join(' ') : err.response?.data?.message || 'Unable to create account.');
    } finally { setLoading(false); }
  };

  return <main className="auth-shell"><section className="auth-card wide"><div className="brand-mark">✦</div><p className="eyebrow"><div className="brand-text">
  <div className="brand-name">MentorX</div>
  <div className="brand-tagline">PROJECTS • TEAMS • IDEAS</div>
</div></p><h1>Build your collaborator profile</h1><p className="subtitle">Join a community where ambitious ideas become successful projects.</p><Alert error={error} success={success}/><form onSubmit={submit} className="grid-form">{input('Full name', 'name')}{input('Email', 'email', 'email')}{input('Password', 'password', 'password')}{input('Confirm password', 'confirmPassword', 'password')}{input('College name', 'college')}{input('Branch', 'branch')}{input('Graduation year', 'graduationYear', 'number')}<label>Experience<select name="experience" value={form.experience} onChange={change}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>{input('GitHub username', 'githubUsername')}{input('LinkedIn URL (optional)', 'linkedinUrl', 'url', true)}{input('Skills (comma-separated)', 'skills')}{input('Google Scholar URL (optional)', 'googleScholarUrl', 'url', true)}<label className="full">Interests (comma-separated)<input name="interests" value={form.interests} onChange={change}/></label><label className="terms full"><input name="acceptedTerms" type="checkbox" checked={form.acceptedTerms} onChange={change}/><span>I agree to the <Link to="/terms" target="_blank">Terms & Conditions</Link> and Privacy Policy.</span></label><button className="full" disabled={loading}>{loading ? 'Creating account...' : 'Create account'}</button></form><p className="switch">Already registered? <Link to="/login">Sign in</Link></p></section></main>;
}
