import { useMemo, useState } from 'react';
import { Bell, Search, X } from 'lucide-react';

const QUICK_LINKS = [
  { label: 'AI Project Mentor', hint: 'Generate project ideas', to: '/project-mentor/idea-generator' },
  { label: 'Feasibility analysis', hint: 'Test a project idea', to: '/project-mentor/feasibility' },
  { label: 'Research papers', hint: 'Find research sources', to: '/project-mentor/research-papers' },
  { label: 'Problem statements', hint: 'Write a clear statement', to: '/project-mentor/problem-statement' },
  { label: 'My projects', hint: 'Your projects', section: 'My projects' },
  { label: 'Saved ideas', hint: 'AI ideas you saved', section: 'Saved ideas' },
  { label: 'Discover teams', hint: 'Find collaborators', section: 'Discover teams' },
];

export default function HomeTopbar({ user, initials, projects, savedIdeas, notifications, navigate, setActive }) {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const results = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return [];
    const matches = (...items) => items.some((item) => String(item || '').toLowerCase().includes(value));
    return [
      ...QUICK_LINKS.filter((item) => matches(item.label, item.hint)).map((item) => ({ key: item.label, label: item.label, hint: item.hint, run: () => item.to ? navigate(item.to) : setActive(item.section) })),
      ...projects.filter((item) => matches(item.title, item.description)).slice(0, 3).map((item) => ({ key: item._id, label: item.title, hint: item.status || 'Project', run: () => setActive('My projects') })),
      ...savedIdeas.filter((item) => matches(item.title, item.description, item.domain)).slice(0, 3).map((item) => ({ key: item._id, label: item.title, hint: item.difficulty || 'Saved idea', run: () => setActive('Saved ideas') })),
    ];
  }, [query, projects, savedIdeas, navigate, setActive]);
  const pick = (result) => { result.run(); setQuery(''); setSearchOpen(false); };

  return (
    <header className="dx-topbar">
      <p className="dx-crumb">Workspace <span>›</span> <b>Overview</b></p>
      <div className="dx-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" value={query} placeholder="Search projects, ideas, pages…" aria-label="Search workspace" onFocus={() => setSearchOpen(true)} onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }} onKeyDown={(event) => { if (event.key === 'Enter' && results[0]) pick(results[0]); }} />
        {query && <button type="button" className="dx-search-clear" aria-label="Clear search" onClick={() => setQuery('')}><X size={14} /></button>}
        {searchOpen && query.trim() && <div className="dx-pop dx-search-pop" role="listbox">{results.length ? results.map((item) => <button type="button" key={item.key} className="dx-pop-item" onClick={() => pick(item)}><b>{item.label}</b><small>{item.hint}</small></button>) : <p className="dx-pop-empty">No results for “{query}”.</p>}</div>}
      </div>
      <div className="dx-top-actions">
        <div className="dx-bell-wrap"><button type="button" className="dx-icon-btn" aria-label="Notifications" aria-expanded={bellOpen} onClick={() => setBellOpen((open) => !open)}><Bell size={18} /></button>{bellOpen && <div className="dx-pop dx-bell-pop">{notifications.length ? notifications.map((item) => <button type="button" key={item.title} className="dx-pop-item" onClick={() => { item.run(); setBellOpen(false); }}><b>{item.title}</b><small>{item.text}</small></button>) : <p className="dx-pop-empty">You’re all caught up.</p>}</div>}</div>
        <span className="avatar large" title={user.name}>{initials}</span>
      </div>
    </header>
  );
}
