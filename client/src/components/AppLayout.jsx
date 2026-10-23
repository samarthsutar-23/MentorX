import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import AppNav from './AppNav';
import PageNav from './PageNav';

export default function AppLayout() {
  const { pathname } = useLocation();
  const isDashboard = pathname === '/dashboard';
  const showPageNav = !isDashboard && pathname !== '/login' && pathname !== '/register';
  const [dashboardCollapsed, setDashboardCollapsed] = useState(false);

  useEffect(() => {
    setDashboardCollapsed(false);
  }, [pathname]);

  const expanded = isDashboard && !dashboardCollapsed;
  const toggle = () => { if (isDashboard) setDashboardCollapsed((value) => !value); };

  return (
    <div className={`app-shell${expanded ? ' nav-expanded' : ''}${isDashboard ? ' dashboard-shell' : ''}`}>
      <AppNav expanded={expanded} onToggle={toggle} dashboard={isDashboard} />
      <div className={`app-content${showPageNav ? ' has-page-nav' : ''}`}>
        {showPageNav && <PageNav />}
        <Outlet />
      </div>
    </div>
  );
}
