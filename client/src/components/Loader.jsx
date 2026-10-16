import { useEffect, useState } from 'react';

/* Small inline spinner — used inside buttons. */
export function Spinner({ size = 16 }) {
  return <span className="spinner" style={{ width: size, height: size }} role="status" aria-label="Loading" />;
}

/* Full loading panel: orbiting rings, cycling status text, progress bar. */
export default function Loader({ title = 'Loading…', text = '', steps = [], compact = false }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (steps.length < 2) return undefined;
    const timer = setInterval(() => setStep((value) => (value + 1) % steps.length), 2200);
    return () => clearInterval(timer);
  }, [steps.length]);

  return (
    <div className={`loader${compact ? ' compact' : ''}`} role="status" aria-live="polite">
      <div className="loader-orbit" aria-hidden="true">
        <span className="ring ring-1" />
        <span className="ring ring-2" />
        <span className="ring ring-3" />
        <span className="core">✦</span>
      </div>
      <h2>{title}<span className="loader-dots" aria-hidden="true"><i /><i /><i /></span></h2>
      {text && <p>{text}</p>}
      {steps.length > 0 && <p className="loader-step" key={step}>{steps[step]}</p>}
      <div className="loader-bar" aria-hidden="true"><span /></div>
    </div>
  );
}

/* Placeholder cards shown while a list loads. */
export function SkeletonCards({ count = 3 }) {
  return (
    <div className="skeleton-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="skeleton-card" key={index}>
          <span className="sk sk-title" /><span className="sk sk-line" /><span className="sk sk-line short" /><span className="sk sk-chips" />
        </div>
      ))}
    </div>
  );
}
