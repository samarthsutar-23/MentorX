import { Component } from 'react';

export default class AppErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('MentorX page render failed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <main
        role="alert"
        style={{
          minHeight: '100vh',
          padding: '3rem 1.5rem',
          display: 'grid',
          placeContent: 'center',
          background: 'var(--background, #f5f4f0)',
          color: 'var(--foreground, #1b1d24)',
        }}
      >
        <section
          style={{
            width: 'min(100%, 680px)',
            padding: '1.5rem',
            border: '1px solid var(--border, #e5e3db)',
            borderRadius: '16px',
            background: 'var(--card, #fff)',
          }}
        >
          <p style={{ marginTop: 0, color: 'var(--error, #b8394a)', fontWeight: 700 }}>
            This page could not be displayed.
          </p>
          <p>The app encountered a rendering error. Reload the page to try again.</p>
          <details>
            <summary>Error details</summary>
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {this.state.error?.message || 'Unknown rendering error'}
            </pre>
          </details>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ marginTop: '1rem', padding: '.65rem 1rem', cursor: 'pointer' }}
          >
            Reload MentorX
          </button>
        </section>
      </main>
    );
  }
}
