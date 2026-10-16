// A freshly generated (not yet saved) feasibility report is handed to the new tab
// through localStorage, because a new tab does not share React state with the opener.
const PREFIX = 'mentorx:feasibility-preview:';
const MAX_AGE = 24 * 60 * 60 * 1000;

export const REPORT_PATH = '/project-mentor/feasibility/report';

export function storePreview({ analysis, project, payload }) {
  const id = `preview-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  try {
    // Drop expired previews so storage doesn't grow.
    Object.keys(localStorage).forEach((key) => {
      if (!key.startsWith(PREFIX)) return;
      try { if (Date.now() - JSON.parse(localStorage.getItem(key)).createdAt > MAX_AGE) localStorage.removeItem(key); } catch { localStorage.removeItem(key); }
    });
    localStorage.setItem(PREFIX + id, JSON.stringify({ analysis, project, payload, createdAt: Date.now() }));
    return id;
  } catch {
    return null;
  }
}

export function readPreview(id) {
  try { return JSON.parse(localStorage.getItem(PREFIX + id)); } catch { return null; }
}

export function removePreview(id) {
  try { localStorage.removeItem(PREFIX + id); } catch { /* ignore */ }
}
