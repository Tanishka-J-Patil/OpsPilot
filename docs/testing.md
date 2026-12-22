# OpsPilot Testing Strategy

## Automated Backend Tests (`server/tests/opspilot.test.js`)

Run with:
```bash
npm --prefix server test
```

The Jest + Supertest suite uses an isolated `mongodb-memory-server` database and an ephemeral HTTP server exposing the controlled `/api/demo/*` endpoints.

### Covered Scenarios
1. **Authentication & RBAC**
   - Invalid login rejected (`401`).
   - Valid login & `GET /api/auth/me` (password stripped).
   - Unauthenticated requests rejected (`401`).
   - Viewers and Engineers blocked from Admin-only actions (`403`).
2. **Service Registry & SSRF Validation**
   - Rejects cloud metadata (`169.254.169.254`), loopback non-demo URLs, private IPs, and non-HTTP schemes.
   - Allows Admin to register explicitly allowlisted `/api/demo/*` endpoints.
3. **Monitoring Engine, Alert Grouping & Incident Automation**
   - Healthy check returns `healthy` with HTTP 200.
   - Slow check exceeds latency threshold and returns `degraded` + `HIGH_LATENCY`.
   - Failure check returns `down`, creates `SERVICE_DOWN` alert, and auto-creates one incident.
   - Repeated failure increments `occurrenceCount` to `2` without creating duplicate alerts or active incidents.
4. **Recommendations, Lifecycle, Recovery Verification & Escalation**
   - Rule-based scoring ranks owner with matching skills and availability highest (`+50 + 30 + 20 = 100`).
   - Admin assignment updates incident and creates in-app notification.
   - Invalid status jumps and direct `RESOLVED` changes are rejected (`400`).
   - Notes record timeline events.
   - Resolution blocked (`409`) while service still fails.
   - Postmortem blocked (`400`) before resolution.
   - Resolution succeeds (`200`) once demo endpoint returns healthy.
   - Postmortem succeeds after resolution; analytics overview reflects live stored metrics.
   - Escalation job flags unacknowledged `P1` incident past cutoff and notifies Admins.

## Frontend Verification Checklist
- Production Vite bundle builds cleanly: `npm --prefix client run build`
- Login page validation and role-based demo account autofill.
- Sidebar navigation across all 12 pages.
- Role-based UI restrictions (Viewers cannot edit/delete/check/resolve; Engineers cannot delete services or assign incidents).
- Empty states render gracefully when no records exist.
- Recovery verification modal displays live probe failure details on `409`.

## Latest Verification Run (2026-12-22)
- **Backend tests (`npm --prefix server test`):** `PASS tests/opspilot.test.js` — **18 passed, 18 total** (ran against local MongoDB 8.0.12 binary via `mongodb-memory-server`).
- **Frontend production build (`npm --prefix client run build`):** Succeeded in `23.02s` (`2108 modules transformed`, `dist/` generated).

