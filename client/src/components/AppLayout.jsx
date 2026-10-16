import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import AppNav from './AppNav';
import PageNav from './PageNav';

const KEY = 'mentorx-nav-expanded';

export default function AppLayout() {
  const { pathname } = useLocation();
  const isDashboard = pathname === '/dashboard';
  // The sign-in page has no Back / Home bar.
  const showPageNav = !isDashboard && pathname !== '/login';

  // Dashboard keeps remembering whether the bar was expanded. Every other page
  // opens with the small icon-only bar.
  const [expanded, setExpanded] = useState(() => {
    if (pathname !== '/dashboard') return false;
    try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
  });

  useEffect(() => {
    if (!isDashboard) { setExpanded(false); return; }
    try { setExpanded(localStorage.getItem(KEY) === '1'); } catch { /* ignore */ }
  }, [isDashboard, pathname]);

  const toggle = () => setExpanded((value) => {
    const next = !value;
    if (isDashboard) {
      try { localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* ignore */ }
    }
    return next;
  });

  return (
    <div className={`app-shell${expanded ? ' nav-expanded' : ''}`}>
      <AppNav expanded={expanded} onToggle={toggle} />
      <div className={`app-content${showPageNav ? ' has-page-nav' : ''}`}>
        {showPageNav && <PageNav />}
        <Outlet />
      </div>
    </div>
  );
}
