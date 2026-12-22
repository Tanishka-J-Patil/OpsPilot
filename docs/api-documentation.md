# OpsPilot API Documentation

Base URL: `http://localhost:5000/api`

All protected routes require:
```
Authorization: Bearer <jwt_token>
```

Standard error response:
```json
{
  "success": false,
  "message": "Human-readable error description"
}
```

## Health Check
- `GET /health` — Public API liveness probe.

## Authentication (`/auth`)
- `POST /auth/login` — Authenticate with `{ email, password }`. Returns `{ success, token, user }`.
- `POST /auth/register` — Self-registration (only when `ALLOW_PUBLIC_REGISTRATION=true`; assigns lowest-privilege `viewer` role).
- `GET /auth/me` *(auth)* — Returns current user profile.
- `PATCH /auth/profile` *(auth)* — Update own `name`, `availability`, `skills`, `jobTitle`, `department`.

## Team Management (`/users`)
- `GET /users` *(auth)* — List users with active incident workload counts. Query params: `role`, `search`, `active`.
- `POST /users` *(admin)* — Create a team member.
- `PATCH /users/:id` *(admin)* — Update user role, skills, availability, active flag, or password.
- `DELETE /users/:id` *(admin)* — Soft-deactivate user account.

## Services (`/services`)
- `GET /services` *(auth)* — List registered services. Supports `status`, `environment`, `category`, `search`, `page`, `limit`.
- `POST /services` *(admin)* — Register service (SSRF-validated URL).
- `GET /services/:id` *(auth)* — Service details, last 30 metrics, recent alerts/incidents, runbooks, uptime stats.
- `PATCH /services/:id` *(admin)* — Update service configuration and thresholds.
- `DELETE /services/:id` *(admin)* — Delete service and its metrics/alerts.
- `POST /services/:id/check` *(admin, engineer)* — Trigger immediate live health check.
- `GET /services/:id/metrics` *(auth)* — Retrieve monitoring history (`limit`, max 200).

## Alerts (`/alerts`)
- `GET /alerts` *(auth)* — Paginated list. Filters: `severity`, `status`, `service`, `search`, `page`, `limit`.
- `GET /alerts/:id` *(auth)* — Alert detail.
- `PATCH /alerts/:id/acknowledge` *(admin, engineer)* — Mark active alert as acknowledged.
- `PATCH /alerts/:id/link-incident` *(admin, engineer)* — Link alert to `{ incidentId }`.

## Incidents (`/incidents`)
- `GET /incidents` *(auth)* — Paginated list. Filters: `status` (or `active`), `severity`, `service`, `assignedTo` (`me`/`unassigned`/id), `escalated`, `search`.
- `POST /incidents` *(admin)* — Manually create an incident.
- `GET /incidents/:id` *(auth)* — Full incident record, notes, timeline, postmortem, engineer recommendations, and relevant runbooks.
- `GET /incidents/:id/recommendations` *(auth)* — Ranked engineer recommendations with score explanations.
- `PATCH /incidents/:id/assign` *(admin)* — Assign `{ engineerId }`, logs timeline event, notifies engineer.
- `PATCH /incidents/:id/status` *(admin, engineer assigned)* — Validated transition (`OPEN → ACKNOWLEDGED → INVESTIGATING → MITIGATED → CLOSED`). Direct transition to `RESOLVED` is rejected.
- `POST /incidents/:id/notes` *(admin, engineer)* — Add investigation note and timeline event.
- `GET /incidents/:id/timeline` *(auth)* — Ordered list of `IncidentEvent` records.
- `POST /incidents/:id/resolve` *(admin, engineer assigned)* — Requires `{ resolutionNotes }` and runs a live health check. Returns `200` if healthy, or `409` if still degraded/down.
- `POST /incidents/:id/postmortem` *(admin, engineer)* — Create postmortem for `RESOLVED`/`CLOSED` incidents.

## Runbooks (`/runbooks`)
- `GET /runbooks` *(auth)* — List runbooks (`service`, `category`, `search`).
- `GET /runbooks/:id` *(auth)* — Get single runbook.
- `POST /runbooks` *(admin)* — Create runbook.
- `PATCH /runbooks/:id` *(admin)* — Update runbook.
- `DELETE /runbooks/:id` *(admin)* — Delete runbook.

## Postmortems (`/postmortems`)
- `GET /postmortems` *(auth)* — List postmortems with linked incident info.
- `GET /postmortems/:id` *(auth)* — Get single postmortem.
- `PATCH /postmortems/:id` *(admin, engineer)* — Update postmortem content.

## Analytics (`/analytics`)
- `GET /analytics/overview` *(auth)* — Dashboard KPIs, MTTA, MTTR, uptime, charts, recent alerts & incidents.
- `GET /analytics/services` *(auth)* — Per-service uptime, latency, checks, and incident counts.
- `GET /analytics/engineers` *(auth)* — Per-engineer workload, resolved counts, and average resolution time.

## Notifications (`/notifications`)
- `GET /notifications` *(auth)* — Current user's notifications and unread count.
- `PATCH /notifications/:id/read` *(auth)* — Mark single notification read.
- `PATCH /notifications/read-all` *(auth)* — Mark all notifications read.

## Demo Endpoints (`/demo`) — Development/Demo Only
Enabled only when `ALLOW_DEMO_ENDPOINTS=true`:
- `GET /demo/health` — Returns HTTP 200 immediately.
- `GET /demo/slow` — Delayed HTTP 200 (`DEMO_SLOW_DELAY_MS`).
- `GET /demo/failure` — Returns HTTP 500.
- `GET /demo/status` — Controllable endpoint reflecting current demo mode.
- `GET /demo/mode` *(auth)* — Inspect current simulator mode.
- `PATCH /demo/mode` *(admin)* — Switch `{ mode: "healthy" | "slow" | "failure" }`.
