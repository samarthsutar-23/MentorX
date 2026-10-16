import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Menu, LogIn, UserPlus, FileText as TermsIcon, Sparkles, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { THEME_OPTIONS, useTheme } from '../context/ThemeContext';
import SectionIcon from './SectionIcon';

// Private menu is grouped into sections. Items: [icon, label, path, dashboard tab, extra active paths]
const PRIVATE_SECTIONS = [
  {
    title: 'Workspace',
    items: [
      ['home', 'Overview', '/dashboard', 'Home'],
      ['projects', 'My projects', '/dashboard', 'My projects'],
      ['bookmark', 'Saved ideas', '/dashboard', 'Saved ideas'],
      ['sparkles', 'AI project mentor', '/project-mentor/idea-generator'],
      ['feasibility', 'Feasibility analysis', '/project-mentor/feasibility'],
      ['details', 'Problem statements', '/project-mentor/problem-statement'],
      ['research', 'Research paper', '/project-mentor/research-papers'],
    ],
  },
  {
    title: 'Collaborate',
    items: [
      ['teams', 'Discover teams', '/dashboard', 'Discover teams'],
      ['messages', 'Message', '/dashboard', 'Messages'],
    ],
  },
];

const PUBLIC_SECTIONS = [{ title: null, items: [
  ['login', 'Sign in', '/login'],
  ['register', 'Create account', '/register'],
  ['terms', 'Terms & Conditions', '/terms'],
] }];

function NavGlyph({ name }) {
  if (name === 'sparkles') return <Sparkles size={19} color="#f59e0b" strokeWidth={2.5} aria-hidden="true" />;
  if (name === 'login') return <LogIn size={19} color="#3b82f6" strokeWidth={2.5} aria-hidden="true" />;
  if (name === 'register') return <UserPlus size={19} color="#22c55e" strokeWidth={2.5} aria-hidden="true" />;
  if (name === 'terms') return <TermsIcon size={19} color="#0ea5e9" strokeWidth={2.5} aria-hidden="true" />;
  return <SectionIcon name={name} size={19} />;
}

export default function AppNav({ expanded, onToggle }) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();

  const sections = user ? PRIVATE_SECTIONS : PUBLIC_SECTIONS;
  const section = params.get('section') || 'Home';

  const isActive = ([, , path, tab, extra = []]) => {
    if (tab) return pathname === '/dashboard' && section === tab;
    return pathname === path || extra.some((p) => pathname.startsWith(p));
  };

  const go = ([, , path, tab]) => {
    navigate(tab && tab !== 'Home' ? `${path}?section=${encodeURIComponent(tab)}` : path);
  };

  const initials = user
    ? user.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()
    : '';
  const cycleTheme = () => {
    const index = THEME_OPTIONS.findIndex((option) => option.value === theme);
    setTheme(THEME_OPTIONS[(index + 1) % THEME_OPTIONS.length].value);
  };
  const selectedTheme = THEME_OPTIONS.find((option) => option.value === theme);

  return (
    <aside className={`sidebar no-print${expanded ? ' is-expanded' : ''}`} aria-label="Main navigation">
      <button
        type="button"
        className="nav-toggle"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-label={expanded ? 'Collapse navigation bar' : 'Expand navigation bar'}
        title={expanded ? 'Collapse navigation bar' : 'Expand navigation bar'}
      >
        <Menu size={20} strokeWidth={2.5} aria-hidden="true" />
        <span>MentorX</span>
      </button>

      <nav>
        {sections.map((group, index) => (
          <div className="nav-group" key={group.title || index} role="group" aria-label={group.title || undefined}>
            {group.title && <p className="nav-group-title">{group.title}</p>}
            {group.items.map((item) => (
              <button
                type="button"
                key={item[1]}
                className={isActive(item) ? 'nav-item active' : 'nav-item'}
                title={item[1]}
                aria-label={item[1]}
                aria-current={isActive(item) ? 'page' : undefined}
                onClick={() => go(item)}
              >
                <i><NavGlyph name={item[0]} /></i>
                <span className="nav-label">{item[1]}</span>
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="appearance-control">
          <label htmlFor="appearance-select">Appearance</label>
          <button
            type="button"
            className="appearance-cycle"
            title={`Appearance: ${selectedTheme?.label} (click to change)`}
            aria-label={`Appearance: ${selectedTheme?.label}. Click to change`}
            onClick={cycleTheme}
          >
            <span aria-hidden="true">{selectedTheme?.icon}</span>
          </button>
          <div className="appearance-select-wrap">
            <span aria-hidden="true">{selectedTheme?.icon}</span>
            <select
              id="appearance-select"
              value={theme}
              onChange={(event) => setTheme(event.target.value)}
              aria-label="Appearance theme"
            >
              {THEME_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
        </div>

        {user && (
          <div className="mini-user">
            <span className="avatar">{initials}</span>
            <div><b>{user.name}</b><small>Online</small></div>
            <button type="button" title="Log out" aria-label="Log out" onClick={logout}>
              <LogOut size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
