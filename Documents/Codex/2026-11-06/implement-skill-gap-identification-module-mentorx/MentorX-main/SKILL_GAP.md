# Skill Gap Identification (Phase 2)

## Data available in this MentorX revision

This codebase has `User`, `Project`, `ProjectRoadmap`, `Task`, and `Milestone` records. It has no team or team membership model. Project tasks can only be assigned to the project owner. User skill data is a list of strings plus one broad self-reported experience level; there is no per-skill proficiency, certification, portfolio verification, availability, or connected GitHub evidence model.

The module therefore uses the authenticated project owner’s profile as the existing team capability snapshot. It does not create placeholder team or user records. Analyses store `teamId: null` and document the scope in `inputSnapshot.teamSource`. Once team membership and skill evidence exist, `calculateSkillGap` and the snapshot mapping are the integration points for those records.

## Scoring

For each required skill:

1. A case/punctuation-insensitive profile skill-name match supplies the profile’s broad experience level; no match gives `None`.
2. Active tasks assigned to the owner estimate capacity: `max(0.25, 1 − 0.10 × min(active assigned tasks, 6))`. Completed tasks do not reduce availability.
3. Profile skill names are self-reported and unverified, so evidence confidence is 0.35. A missing skill has confidence 0.
4. Capacity is `min(1, available proficiency / required proficiency) × task availability × evidence confidence` for a matched skill; otherwise 0.
5. Gap score is `round(100 × (1 − capacity))`.
6. Overall coverage is the importance-weighted mean of skill capacities, expressed as a percentage. Importance weights are Low 1, Medium 2, High 3, Critical 4.
7. Severity is No Gap for a fully available skill, Low below 60, Medium from 60–84, High from 85, and Critical when a Critical-importance skill has a score of at least 85.

Because the current database has no skill-level verification evidence, a self-reported skill cannot reach `Available`/`No Gap`; the dashboard will show it as partially available at best. The UI states this constraint and exposes the confidence and score methodology. AI does not calculate or alter numerical scores.

## APIs

All endpoints require the existing `protect` middleware. Project and analysis reads are owner-scoped.

- `POST /api/skill-gap/analyze` — accepts `projectId`, optional `requiredSkills`, and optional `additionalInformation`.
- `GET /api/projects/:projectId/skill-gap` — returns the latest owner-scoped analysis, if any.
- `GET /api/skill-gap/:analysisId` — returns one owner-scoped analysis.
- `PATCH /api/skill-gap/:analysisId/skills` — re-calculates and stores a new version with the supplied `requiredSkills`.
- `POST /api/skill-gap/:analysisId/regenerate` — generates a new version from current project data and AI skill identification.
- `GET /api/skill-gap/:analysisId/recommendations` — returns stored recommendations.

AI inference uses the existing Gemini client. Output is parsed, bounded, normalized, and checked. When AI recommendations fail, the backend returns conservative rule-based suggestions; when AI skill inference fails, saved project stack/roadmap skill data can seed an analysis. If neither AI nor saved skill inputs are available, the API returns a clear error. API keys remain server-side.

## Run

From `server/`, configure the existing required `MONGODB_URI` and `JWT_SECRET`, and optionally the existing Gemini key, then run `npm install` and `npm run dev`.

From `client/`, run `npm install` and `npm run dev`. The page is available at `/team-matchmaker/skill-gap` for signed-in users.

Run the scoring tests with `npm test` from `server/`.
