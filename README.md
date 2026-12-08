# MentorX
This is education based platform which helps user in Match Collaborate and Create

## Assessment production deployment

Before enabling assessment traffic, configure `MONGODB_URI`, `JWT_SECRET`, Gemini settings, and `JUDGE0_URL` (plus `JUDGE0_API_KEY` when required). From `server/`, run:

```bash
npm run db:init-assessment-indexes
npm start
```

The initialization command is non-destructive: it creates and verifies declared assessment indexes but never calls `syncIndexes()` or drops data/indexes. Startup repeats this verification and fails before listening if an index cannot be created or verified. If a required unique index reports duplicate records, stop deployment and use an operator-reviewed migration to retain one canonical record per key; do not delete records blindly.

Assessment API rate limits use MongoDB and therefore work across application instances and restarts. Defaults per 15-minute window are generation `4`, execution `20`, prediction reveal `6`, submission `6`, and aggregation retry `10`. Configure `ASSESSMENT_RATE_LIMIT_WINDOW_SECONDS` and `ASSESSMENT_RATE_LIMIT_<OPERATION>` to tune per-user limits. Optional fleet-wide caps use `ASSESSMENT_GLOBAL_RATE_LIMIT_<OPERATION>`; an omitted or `0` global value disables that cap, while malformed, negative, decimal, infinite, or excessively large configured values fail startup.

### Assessment recovery and adaptive quiz

After MongoDB and assessment-index verification, each application instance starts an aggregation recovery worker. It uses the existing database lease claim, so simultaneous instances may poll but cannot process the same cycle at once. Defaults are a 30-second poll, a batch of 20 cycles, a 60-second lease, five automatic attempts, and exponential retry backoff starting at 30 seconds. Tune these bounded settings with `ASSESSMENT_AGGREGATION_WORKER_INTERVAL_SECONDS`, `ASSESSMENT_AGGREGATION_WORKER_BATCH_SIZE`, `ASSESSMENT_AGGREGATION_LEASE_SECONDS`, `ASSESSMENT_AGGREGATION_MAX_ATTEMPTS`, and `ASSESSMENT_AGGREGATION_RETRY_BASE_SECONDS`. Failed cycles that reach the automatic retry bound remain durable and can still use the authenticated manual retry endpoint.

Adaptive quizzes generate only the initial question at creation. Each server-validated answer raises difficulty by one level when correct and lowers it by one level when incorrect, bounded as Easy → Medium → Hard. The next prompt is generated only after that answer is persisted; the browser receives only the current question, never answer keys, correctness metadata, or future prompts.

Required assessment configuration is `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY` (or numbered `GEMINI_API_KEY_n` values), and `JUDGE0_URL`; configure `JUDGE0_API_KEY` when the execution provider requires it. The server connects to MongoDB, creates and verifies required indexes, then starts HTTP traffic and the recovery worker; on `SIGINT`/`SIGTERM` it stops polling before closing the server.

Authenticated assessment endpoints are `GET/POST /api/assessments`, `GET /api/assessments/:id`, `POST /api/assessments/execute`, `POST /api/assessments/:id/prediction/reveal`, `POST /api/assessments/:id/submit`, `POST /api/assessments/:id/quiz/answer`, `POST /api/assessments/:id/quiz/next`, `POST /api/assessments/cycles/:cycleId/aggregation/retry`, and `GET /api/assessments/verified-skills`.

Run `npm test` in `server/`, `npm run build` in `client/`, and `git diff --check` from the repository root before deployment.
