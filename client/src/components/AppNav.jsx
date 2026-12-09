import { useEffect, useState } from 'react';
import {
  BookOpen,
  Bell,
  Bookmark,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  Cpu,
  FileText,
  Folder,
  Home,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Route,
  Sparkles,
  UserPlus,
  Users,
  Target,
  BriefcaseBusiness
} from 'lucide-react';

import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { THEME_OPTIONS, useTheme } from '../context/ThemeContext';
import './AppNav.css';

const PRIVATE_SECTIONS = [
  {
    title: 'Workspace',
    items: [
      ['home', 'Home', '/dashboard', 'Home'],
      ['projects', 'My projects', '/dashboard', 'My projects'],
      ['bookmark', 'Saved ideas', '/dashboard', 'Saved ideas'],
      ['teams', 'Discover teams', '/dashboard', 'Discover teams'],
      ['messages', 'Messages', '/dashboard', 'Messages']
    ]
  },
  {
    title: 'Project Mentor',
    items: [
      ['sparkles', 'AI Project Mentor', '/project-mentor/idea-generator'],
      ['details', 'Problem statements', '/project-mentor/problem-statement'],
      ['research', 'Research papers', '/project-mentor/research-papers'],
      ['feasibility', 'Feasibility analysis', '/project-mentor/feasibility'],
      ['cpu', 'Technology stack', '/project-mentor/technology-stack'],
      ['roadmap', 'Project roadmap', '/project-mentor/roadmap'],
      ['weekly', 'Weekly planning', '/project-mentor/weekly-planning'],
      ['progress', 'Project progress', '/project-mentor/progress']
    ]
  },
  {
    title: 'Team Matchmaker',
    items: [
      ['assessments', 'Skill Assessments', '/assessments'],
      ['target', 'Skill gap identification', '/team-matchmaker/skill-gap'],
      ['roles', 'Role recommendation', '/team-matchmaker/role-recommendation'],
      ['teams', 'Skill-based matching', '/team-matchmaker/skill-matching'],
      ['notifications', 'My invitations', '/my-invitations']
    ]
  }
];
  

const PUBLIC_SECTIONS = [
  {
    title: null,
    items: [
      ['login', 'Sign in', '/login'],
      ['register', 'Create account', '/register'],
      ['terms', 'Terms & Conditions', '/terms']
    ]
  }
];

function NavGlyph({ name, active }) {
  const props = {
    size: 20,
    strokeWidth: 2,
    'aria-hidden': true
  };

  if (name === 'home') return <Home {...props} fill={active ? 'currentColor' : 'none'} />;
  if (name === 'projects') return <Folder {...props} fill="currentColor" />;
  if (name === 'progress') return <ClipboardCheck {...props} />;
  if (name === 'roadmap') return <Route {...props} />;
  if (name === 'weekly') return <CalendarDays {...props} />;
  if (name === 'bookmark') return <Bookmark {...props} />;
  if (name === 'teams') return <Users {...props} />;
  if (name === 'target') return <Target {...props} />;
  if (name === 'assessments') return <ClipboardCheck {...props} />;
  if (name === 'roles') return <BriefcaseBusiness {...props} />;
  if (name === 'sparkles') return <Sparkles {...props} />;
  if (name === 'feasibility') return <ClipboardCheck {...props} />;
  if (name === 'cpu') return <Cpu {...props} />;
  if (name === 'research') return <BookOpen {...props} />;
  if (name === 'notifications') return <Bell {...props} />;
  if (name === 'details' || name === 'terms') return <FileText {...props} />;
  if (name === 'messages') return <MessageSquare {...props} fill="currentColor" />;
  if (name === 'login') return <LogIn {...props} />;

  return <UserPlus {...props} />;
}

export default function AppNav({ expanded, onToggle, dashboard = false }) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();

  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();

  const [overlayOpen, setOverlayOpen] = useState(false);

  const section = params.get('section') || 'Home';

  const initials = user?.name
    ?.split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isActive = ([, , path, tab]) =>
    tab
      ? pathname === '/dashboard' && section === tab
      : pathname === path;

  const go = ([, , path, tab]) =>
    navigate(
      tab && tab !== 'Home'
        ? `${path}?section=${encodeURIComponent(tab)}`
        : path
    );

  const navExpanded = dashboard ? expanded : overlayOpen;

  useEffect(() => {
    setOverlayOpen(false);
  }, [pathname]);

  useEffect(() => {
    const close = (event) => {
      if (event.key === 'Escape') {
        setOverlayOpen(false);
      }
    };

    window.addEventListener('keydown', close);

    return () => window.removeEventListener('keydown', close);
  }, []);

  return (
    <div className="app-nav-slot">
      <button
        type="button"
        className="sidebar-drawer-trigger"
        aria-label="Open navigation"
        onClick={() => setOverlayOpen(true)}
      >
        <Menu size={20} />
      </button>

      {overlayOpen && !dashboard && (
        <button
          type="button"
          className="nav-backdrop"
          aria-label="Close navigation"
          onClick={() => setOverlayOpen(false)}
        />
      )}

      <aside
        className={`sidebar no-print${navExpanded ? ' is-expanded' : ''}${dashboard ? ' dashboard-sidebar' : ''}${overlayOpen ? ' overlay-open' : ''}`}
        aria-label="Main navigation"
      >
        <button
          type="button"
          className="nav-toggle"
          onClick={() =>
            dashboard
              ? onToggle()
              : setOverlayOpen((value) => !value)
          }
          aria-expanded={navExpanded}
          aria-label={
            navExpanded
              ? 'Collapse navigation'
              : 'Expand navigation'
          }
        >
          <Menu size={20} aria-hidden="true" />
          <span>MentorX</span>
        </button>

        <nav>
          {(user ? PRIVATE_SECTIONS : PUBLIC_SECTIONS).map(
            (group, index) => (
              <div
                className="nav-group"
                key={group.title || index}
              >
                {group.title && (
                  <p className="nav-group-title">
                    {group.title}
                  </p>
                )}

                {group.items.map((item) => (
                  <button
                    type="button"
                    key={item[1]}
                    className={
                      isActive(item)
                        ? 'nav-item active'
                        : 'nav-item'
                    }
                    data-icon={item[0]}
                    title={item[1]}
                    aria-label={item[1]}
                    onClick={() => go(item)}
                  >
                    <i>
                      <NavGlyph
                        name={item[0]}
                        active={isActive(item)}
                      />
                    </i>

                    <span className="nav-label">
                      {item[1]}
                    </span>
                  </button>
                ))}
              </div>
            )
          )}
        </nav>

        <div className="sidebar-bottom">
          <div className="appearance-control">
            <label htmlFor="appearance-mode">
              Appearance
            </label>

            <div className="appearance-select">
              <Moon size={16} aria-hidden="true" />

              <select
                id="appearance-mode"
                value={theme}
                onChange={(event) =>
                  setTheme(event.target.value)
                }
                aria-label="Appearance"
              >
                {THEME_OPTIONS.map((option) => (
                  <option
                    key={option.value}
                    value={option.value}
                  >
                    {option.label}
                  </option>
                ))}
              </select>

              <ChevronDown size={16} aria-hidden="true" />
            </div>
          </div>

          {user && (
            <div className="mini-user">
              <span className="avatar">{initials}</span>

              <div>
                <b>{user.name}</b>
                <small>Online</small>
              </div>

              <button
                type="button"
                title="Log out"
                aria-label="Log out"
                onClick={logout}
              >
                <LogOut size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
