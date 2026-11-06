import { useEffect, useState } from 'react';
import { getPendingRequests, subscribeToRequests } from '../services/loadingStore';

export default function GlobalLoading() {
  const [pending, setPending] = useState(getPendingRequests);
  const [visible, setVisible] = useState(false);

  useEffect(() => subscribeToRequests(setPending), []);
  useEffect(() => {
    if (!pending) {
      setVisible(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setVisible(true), 150);
    return () => window.clearTimeout(timer);
  }, [pending]);

  return <div className={`global-loading${visible ? ' is-visible' : ''}`} aria-hidden="true"><span /></div>;
}
