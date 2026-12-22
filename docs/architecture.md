# OpsPilot Architecture

## High-Level Design

OpsPilot follows a clean three-tier MERN architecture:

1. **Presentation Layer (`client/`)**: React 18 SPA bundled with Vite, styled with Tailwind CSS, using React Router DOM for protected routes, Axios for API communication with automatic JWT attachment, and Recharts for visualizations.
2. **Application Layer (`server/`)**: Modular Express.js API organized into `config`, `models`, `routes`, `middleware`, `controllers`, `services`, `jobs`, `seed`, `utils`, and `tests`.
3. **Persistence Layer (MongoDB Atlas)**: 10 Mongoose collections with explicit indexes, partial unique indexes, validation, and timestamps.

## Core Data Flows

### 1. Monitoring & Alert Grouping Flow
1. `node-cron` runs `runMonitoringSweep()` on `MONITOR_INTERVAL`.
2. An in-memory `isSweepRunning` guard prevents overlapping sweeps.
3. For each enabled service whose `monitoringInterval` has elapsed, `checkServiceHealth()` runs.
4. `validateMonitoringTarget()` validates URL format, protocol, credentials, blocked hostnames, and DNS-resolved IP addresses to block SSRF. Each redirect hop (max 3) is re-validated before following.
5. Results are saved to `metrics` and mirrored onto the `Service` document (`status`, `lastCheckedAt`, `lastResponseTime`, `lastStatusCode`, `consecutiveFailures`).
6. If `healthy`, active/acknowledged alerts for that service are marked `resolved`.
7. If `degraded` or `down`, `createOrGroupAlert()` computes `fingerprint = "${serviceId}:${alertType}"`. If an active/acknowledged alert with the same fingerprint exists inside `ALERT_GROUP_WINDOW_MINUTES`, `occurrenceCount` is incremented instead of creating a duplicate alert.

### 2. Automated Incident Creation
- Qualifying alerts (any availability failure, Production `HIGH_LATENCY`, or repeated `HIGH_LATENCY` with `occurrenceCount >= 2`) trigger `createOrAttachIncidentFromAlert()`.
- An incident fingerprint (`${serviceId}:availability` or `${serviceId}:latency`) combined with a MongoDB partial unique index prevents duplicate active incidents even under concurrent checks.
- On creation, `rankEngineersForService()` computes the top recommendation and logs both `Incident Created` and `Engineer Recommended` timeline events.

### 3. Rule-Based Engineer Recommendation
Deterministic scoring with transparent reasons:
- `+50` if the engineer is the service owner
- `+30` if any engineer skill matches the service category, tags, or name tokens
- `+20` if availability is `available`
- `-10` per active assigned incident (`OPEN`, `ACKNOWLEDGED`, `INVESTIGATING`, `MITIGATED`)

### 4. Recovery Verification
`POST /api/incidents/:id/resolve` requires:
1. Resolution notes (≥ 5 characters).
2. A live HTTP probe executed with `trigger: 'recovery_verification'`.
3. Only if the live check returns `healthy` is the incident marked `RESOLVED` with `recoveryVerified: true` and `recoveryCheckMetric` linked. Otherwise the API returns `HTTP 409` and logs `Recovery Verification Failed`.

### 5. In-App Escalation
`escalationJob.js` periodically scans for `OPEN` incidents with severity `P1` or `P2`, `escalated: false`, older than `ESCALATION_TIMEOUT_MINUTES`. Matching incidents are marked escalated, receive an `Incident Escalated` timeline event, and generate in-app `Notification` documents for all active Admins.

## Security Measures
- Passwords hashed with `bcryptjs` (salt rounds: 12) and excluded from default queries (`select: false`).
- JWT verification and role-based authorization (`protect`, `authorize`) on all protected routes.
- SSRF prevention blocking private/loopback/link-local/metadata IP ranges, `.local`/`.internal` hostnames, non-HTTP schemes, embedded credentials, and unsafe redirects.
- Explicit allowlist for local demo endpoints (`ALLOW_DEMO_ENDPOINTS` + `ALLOWED_DEMO_ORIGINS` + `/api/demo/*` path check).
- `helmet` security headers, CORS origin restriction, and auth endpoint rate limiting.
