# Research Paper Recommendation — Feature-only extract

This is just the Research Paper Recommendation slice of the MentorX project,
pulled out of the full app zip. It's not a standalone runnable project — it's
meant to be dropped back into your existing MentorX codebase (or used as a
reference / diff source).

## Files included

### Backend
- `server/controllers/researchPaperController.js` — request handlers for
  recommendations, analysis, save/list/delete of papers.
- `server/services/researchPaperService.js` — orchestrates search across
  sources, dedup, ranking, relevance scoring.
- `server/services/academicSources/arxiv.js`
- `server/services/academicSources/crossref.js`
- `server/services/academicSources/semanticScholar.js`
- `server/models/ResearchPaper.js` — Mongoose model for saved papers.
- `server/routes/researchPaperRoutes.js` — `/api/research-papers/*` routes.
- `server/middleware/rateLimitMiddleware.js` — **shared file**, see note below.

### Frontend
- `client/src/pages/ResearchPapers.jsx` — the `/project-mentor/research-papers` page.
- `client/src/components/PaperCard.jsx`
- `client/src/components/PaperDetailModal.jsx`
- `client/src/components/AnalysisModal.jsx`

These three components are used only by `ResearchPapers.jsx`, so they belong
entirely to this feature.

## Not included (deliberately) — shared/core files you already have

These files were touched when the feature was built, but they're shared with
the rest of the app (auth, idea generator, dashboard, etc.), so they were left
out of this extract. If you're moving this feature into a fresh project,
you'll need the equivalents of:

- `server/server.js` — mounts `researchPaperRoutes` on `/api/research-papers`
  and the `/api/ai/research-papers*` endpoints via `aiRoutes.js`.
- `server/routes/aiRoutes.js` — wires
  `getResearchPaperRecommendations` / `analyzeResearchPapers` from
  `researchPaperController.js` behind `researchRateLimit` /
  `researchAnalyzeRateLimit`.
- `server/middleware/authMiddleware.js` (`protect`) — JWT auth used on all
  research-paper routes.
- `server/config/db.js` — MongoDB connection reused by `ResearchPaper.js`.
- `server/utils/AppError.js` — used by the rate limiter and controller error handling.
- `client/src/App.jsx` — has the route
  `<Route path="/project-mentor/research-papers" element={<ResearchPapers/>}/>`.
- `client/src/pages/Dashboard.jsx` — has the "Research Papers" nav item that
  navigates to that route.
- `client/src/services/api.js`, `client/src/context/ThemeContext.jsx`,
  `client/src/components/Alert.jsx` — shared utilities `ResearchPapers.jsx`
  imports.

## Note on `rateLimitMiddleware.js`

This file is **shared** — it also exports `aiRateLimit`, used by the Idea
Generator feature. It's included here (whole file) because
`researchRateLimit` and `researchAnalyzeRateLimit` live in it, but don't
delete the `aiRateLimit` export if you're merging this into a project that
still has the idea generator.
