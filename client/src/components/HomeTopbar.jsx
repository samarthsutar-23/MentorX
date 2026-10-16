import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Search, X } from 'lucide-react';
import { openProjectReportPdf } from '../utils/projectReportPdf';

// Pages / dashboard tabs reachable from search.
const QUICK_LINKS = [
  { label: 'AI Project Mentor', hint: 'Generate project ideas', to: '/project-mentor/idea-generator' },
  { label: 'Feasibility analysis', hint: 'Test a project’s realistic path', to: '/project-mentor/feasibility' },
  { label: 'Research Papers', hint: 'Find real papers', to: '/project-mentor/research-papers' },
  { label: 'Problem statements', hint: 'Write a problem statement', to: '/project-mentor/problem-statement' },
  { label: 'My projects', hint: 'Your projects', section: 'My projects' },
  { label: 'Saved ideas', hint: 'Ideas you saved', section: 'Saved ideas' },
  { label: 'Discover teams', hint: 'Find teams to join', section: 'Discover teams' },
];

export default function HomeTopbar({ user, initials, projects, savedIdeas, notifications, navigate, setActive }) {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [readCount, setReadCount] = useState(0);
  const searchRef = useRef(null);
  const bellRef = useRef(null);

  useEffect(() => {
    const close = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) setSearchOpen(false);
      if (bellRef.current && !bellRef.current.contains(event.target)) setBellOpen(false);
    };
    const esc = (event) => { if (event.key === 'Escape') { setSearchOpen(false); setBellOpen(false); } };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const match = (...values) => values.some((value) => String(value || '').toLowerCase().includes(q));
    const groups = [
      { title: 'Pages', items: QUICK_LINKS.filter((l) => match(l.label, l.hint)).map((l) => ({ key: l.label, label: l.label, hint: l.hint, run: () => (l.to ? navigate(l.to) : setActive(l.section)) })) },
      { title: 'Projects', items: projects.filter((p) => match(p.title, p.description, ...(p.techStack || []))).slice(0, 4).map((p) => ({ key: p._id, label: p.title, hint: p.status, run: () => setActive('My projects') })) },
      { title: 'Saved ideas', items: savedIdeas.filter((i) => match(i.title, i.description, i.domain)).slice(0, 4).map((i) => ({ key: i._id, label: i.title, hint: i.difficulty, run: () => openProjectReportPdf(i).catch(() => {}) })) },
    ];
    return groups.filter((g) => g.items.length);
  }, [query, projects, savedIdeas, navigate, setActive]);

  const pick = (item) => { item.run(); setSearchOpen(false); setQuery(''); };
  const unread = Math.max(notifications.length - readCount, 0);
  const toggleBell = () => {
    setBellOpen((open) => !open);
    setReadCount(notifications.length);
  };

  return (
    <header className="dx-topbar">
      <p className="dx-crumb">Workspace <span>›</span> <b>Overview</b></p>

      <div className="dx-search" ref={searchRef}>
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          value={query}
          placeholder="Search projects, ideas, pages…"
          aria-label="Search workspace"
          onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }}
          onFocus={() => setSearchOpen(true)}
          onKeyDown={(event) => { if (event.key === 'Enter' && results[0]) pick(results[0].items[0]); }}
        />
        {query && (
          <button type="button" className="dx-search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
            <X size={14} aria-hidden="true" />
          </button>
        )}
        {searchOpen && query.trim() && (
          <div className="dx-pop dx-search-pop" role="listbox">
            {results.length ? results.map((group) => (
              <div key={group.title}>
                <p className="dx-pop-title">{group.title}</p>
                {group.items.map((item) => (
                  <button type="button" key={item.key} className="dx-pop-item" onClick={() => pick(item)}>
                    <b>{item.label}</b><small>{item.hint}</small>
                  </button>
                ))}
              </div>
            )) : <p className="dx-pop-empty">No results for “{query}”.</p>}
          </div>
        )}
      </div>

      <div className="dx-top-actions">
        <div className="dx-bell-wrap" ref={bellRef}>
          <button type="button" className="dx-icon-btn" aria-label={`Notifications${unread ? `, ${unread} new` : ''}`} aria-expanded={bellOpen} onClick={toggleBell}>
            <Bell size={18} aria-hidden="true" />
            {unread > 0 && <span className="dx-badge">{unread}</span>}
          </button>
          {bellOpen && (
            <div className="dx-pop dx-bell-pop">
              <p className="dx-pop-title">Notifications</p>
              {notifications.length ? notifications.map((item) => (
                <button type="button" key={item.title} className="dx-pop-item" onClick={() => { item.run(); setBellOpen(false); }}>
                  <b>{item.title}</b><small>{item.text}</small>
                </button>
              )) : <p className="dx-pop-empty">You’re all caught up.</p>}
            </div>
          )}
        </div>
        <span className="avatar large" title={user.name}>{initials}</span>
      </div>
    </header>
  );
}
