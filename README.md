# OpsPilot – Intelligent Incident Detection and Reliability Management Platform

**Tagline:** Detect problems. Assign engineers. Restore services.

OpsPilot is a full-stack MERN application built for the **Frigga Cloud Labs** 72-hour Software Developer Intern assessment. It centralizes HTTP service monitoring, alert deduplication, automated incident creation, rule-based engineer recommendations, structured incident investigation, live recovery verification, runbooks, escalation notifications, reliability analytics, and postmortem reports.

> **Important scope note:** OpsPilot does **not** pretend to automatically fix software bugs. Engineers investigate issues and restore services. OpsPilot detects failures, coordinates incident response, tracks the timeline, and verifies recovery via a live health check before allowing resolution.

---

## Problem Statement

When engineering teams operate multiple services (payment APIs, authentication services, notification workers, databases), failures and slowdowns create recurring operational issues:
- Teams learn about outages too late.
- Repeated health-check failures generate duplicate alert noise.
- It is unclear who should investigate first.
- Investigation notes, status transitions, and actions are scattered.
- Incidents are sometimes closed before the service has actually recovered.

## Solution

OpsPilot provides a single platform backed by MongoDB that:
1. Continuously probes registered HTTP endpoints via `node-cron` (with overlap guards and SSRF protection).
2. Classifies every check as **Healthy**, **Degraded** (above latency threshold), or **Down** (HTTP error, timeout, DNS/connection failure).
3. Groups repeated identical alerts using a service + alert type fingerprint inside a configurable time window.
4. Automatically creates an incident for qualifying serious alerts while preventing duplicate active incidents for the same problem.
5. Ranks engineers using a transparent, rule-based scoring formula (no black-box ML).
6. Enforces a validated incident lifecycle (`OPEN → ACKNOWLEDGED → INVESTIGATING → MITIGATED → RESOLVED → CLOSED`) with an immutable timeline.
7. Requires resolution notes **and** a passing live health check before allowing an incident to be marked `RESOLVED`.
8. Escalates unacknowledged `P1`/`P2` incidents in-app after a configurable timeout.
9. Tracks runbooks, postmortems, and real MongoDB-aggregated reliability metrics (MTTA, MTTR, uptime, latency, engineer workload).

---

## Main Features

- **Authentication & RBAC:** JWT authentication with `bcryptjs` password hashing and three roles (`admin`, `engineer`, `viewer`).
- **Real-Time Operations Dashboard:** MongoDB-computed KPIs, health distribution chart, severity distribution chart, recent incidents, and recent alerts.
- **Service Registry:** CRUD for monitored services, URL/SSRF validation, manual health checks, and response-time history charts.
- **Controlled Local Demo Endpoints:** Built-in `/api/demo/health`, `/api/demo/slow`, `/api/demo/failure`, and controllable `/api/demo/status` endpoints clearly marked as development/demo only.
- **Alert Management:** Fingerprint-based deduplication, occurrence counting, filtering, acknowledgement, and linking to incidents.
- **Incident Management:** Validated status transitions, investigation notes, full activity timeline, related alerts, and escalation flags.
- **Intelligent Engineer Recommendation:** Rule-based scoring:
  - Service owner: `+50`
  - Matching skills: `+30`
  - Available status: `+20`
  - Each active assigned incident: `-10`
- **Recovery Verification:** Blocks resolution (`HTTP 409`) unless a fresh live health check returns `healthy`.
- **In-App Escalation & Notifications:** Background job flags unacknowledged `P1`/`P2` incidents and sends in-app notifications to Admins/DevOps Leads.
- **Runbooks:** Admin-managed troubleshooting playbooks surfaced inside Incident Details.
- **Analytics & Reports:** Recharts visualizations powered by MongoDB aggregation pipelines.
- **Postmortems:** Structured post-incident reviews restricted to `RESOLVED` or `CLOSED` incidents.

---

## Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router DOM, Axios, Recharts, Lucide React
- **Backend:** Node.js, Express.js, Mongoose, JWT (`jsonwebtoken`), `bcryptjs`, `node-cron`, `express-validator`, `helmet`, `cors`, `express-rate-limit`
- **Database:** MongoDB Atlas (Mongoose ODM)
- **Testing:** Jest, Supertest, `mongodb-memory-server`

---

## System Architecture

```
React + Vite Client (localhost:5177)
        │  REST API + JWT Bearer Token
        ▼
Express.js Backend (localhost:5000)
   ├── Auth & RBAC Middleware
   ├── Controllers & Validation (express-validator)
   ├── Services:
   │    ├── monitorService (SSRF-safe HTTP probes + redirect validation)
   │    ├── alertService (fingerprint deduplication)
   │    ├── incidentService (lifecycle + timeline + notifications)
   │    ├── recommendationService (rule-based scoring)
   │    ├── escalationService (in-app escalation)
   │    └── analyticsService (MongoDB aggregations)
   ├── Background Jobs (node-cron with overlap guards)
   └── Demo Endpoints (/api/demo/* — development/demo only)
        │
        ▼
MongoDB Atlas (10 collections)
```

See [docs/architecture.md](docs/architecture.md), [docs/database-schema.md](docs/database-schema.md), and [docs/api-documentation.md](docs/api-documentation.md) for details.

---

## Folder Structure

```
OpsPilot/
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
├── server/
│   ├── config/
│   ├── controllers/
│   ├── jobs/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── seed/
│   ├── services/
│   ├── tests/
│   ├── utils/
│   ├── app.js
│   ├── server.js
│   ├── .env.example
│   └── package.json
├── docs/
│   ├── api-documentation.md
│   ├── architecture.md
│   ├── code0-activity-log.md
│   ├── database-schema.md
│   └── testing.md
├── .gitignore
└── README.md
```

---

## Installation & Setup

### Prerequisites
- Node.js 18+ (tested with Node v24.14.1)
- npm 9+
- A MongoDB Atlas cluster connection string (or local MongoDB instance)

### 1. Install Dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### 2. Configure Environment Variables

Copy the example files:
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Update `server/.env` with your MongoDB Atlas URI and a strong `JWT_SECRET`:
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/opspilot?retryWrites=true&w=majority
JWT_SECRET=<generate-a-strong-random-string-min-32-chars>
CLIENT_URL=http://localhost:5177
MONITOR_INTERVAL=60
ESCALATION_INTERVAL=60
ESCALATION_TIMEOUT_MINUTES=15
ALERT_GROUP_WINDOW_MINUTES=30
HEALTH_CHECK_TIMEOUT_MS=5000
ALLOW_DEMO_ENDPOINTS=true
ALLOWED_DEMO_ORIGINS=http://localhost:5000,http://127.0.0.1:5000
DEMO_SLOW_DELAY_MS=1800
```

> Never commit `.env` files or secrets to Git.

### 3. Seed Demo Data
```bash
npm --prefix server run seed
```

### 4. Run Backend & Frontend
In two terminals:
```bash
# Terminal 1 — Backend API & Monitoring Engine
npm --prefix server run dev

# Terminal 2 — React Frontend
npm --prefix client run dev
```

Open `http://localhost:5177`.

---

## Demo Accounts (Local Demonstration Only)

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| Admin / DevOps Lead | Aarav Mehta | `admin@opspilot.dev` | `Admin@12345` |
| Engineer (Payments/API) | Priya Nair | `priya@opspilot.dev` | `Engineer@12345` |
| Engineer (Auth/Security) | Arjun Verma | `arjun@opspilot.dev` | `Engineer@12345` |
| Engineer (Notifications/DB) | Maya Kapoor | `maya@opspilot.dev` | `Engineer@12345` |
| Viewer / Engineering Manager | Rohan Desai | `manager@opspilot.dev` | `Viewer@12345` |

---

## End-to-End Demonstration Workflow

1. Log in as **Admin** (`admin@opspilot.dev`).
2. Open **Services** — the seeded `Demo Payments API (Controllable)` points to `/api/demo/status`.
3. Click **Check** to confirm **Healthy** (`HTTP 200`).
4. Go to **Settings → Local Demo Service Simulator** and switch mode to **Failure (HTTP 500)**.
5. Return to **Services** and click **Check**. OpsPilot detects `down`, creates a `SERVICE_DOWN` alert, and auto-creates an incident.
6. Run **Check** a second time to verify duplicate alert grouping (`×2`) with **no** duplicate incident.
7. Open the incident from **Incidents**, review the **Engineer Recommendation** breakdown, and click **Accept Recommendation** to assign **Priya Nair**.
8. Log out and sign in as **Priya** (`priya@opspilot.dev`).
9. Acknowledge the incident, move it to `INVESTIGATING`, and add an investigation note.
10. Click **Verify & Resolve** while the demo service is still failing — OpsPilot blocks resolution (`409`) and logs `Recovery Verification Failed`.
11. As Admin (in another window or by switching back), set demo mode back to **Healthy (HTTP 200)**.
12. As Priya, run **Verify & Resolve** again with resolution notes — the live probe passes and the incident becomes `RESOLVED`.
13. Review the **Incident Timeline**, updated **Dashboard / Analytics**, and publish a **Postmortem**.

---

## API Overview

| Group | Endpoints |
| --- | --- |
| Auth | `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`, `PATCH /api/auth/profile` |
| Users | `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id`, `DELETE /api/users/:id` |
| Services | `GET /api/services`, `POST /api/services`, `GET /api/services/:id`, `PATCH /api/services/:id`, `DELETE /api/services/:id`, `POST /api/services/:id/check`, `GET /api/services/:id/metrics` |
| Alerts | `GET /api/alerts`, `GET /api/alerts/:id`, `PATCH /api/alerts/:id/acknowledge`, `PATCH /api/alerts/:id/link-incident` |
| Incidents | `GET /api/incidents`, `POST /api/incidents`, `GET /api/incidents/:id`, `GET /api/incidents/:id/recommendations`, `PATCH /api/incidents/:id/assign`, `PATCH /api/incidents/:id/status`, `POST /api/incidents/:id/notes`, `GET /api/incidents/:id/timeline`, `POST /api/incidents/:id/resolve`, `POST /api/incidents/:id/postmortem` |
| Runbooks | `GET /api/runbooks`, `GET /api/runbooks/:id`, `POST /api/runbooks`, `PATCH /api/runbooks/:id`, `DELETE /api/runbooks/:id` |
| Postmortems | `GET /api/postmortems`, `GET /api/postmortems/:id`, `PATCH /api/postmortems/:id` |
| Analytics | `GET /api/analytics/overview`, `GET /api/analytics/services`, `GET /api/analytics/engineers` |
| Notifications | `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all` |
| Demo (dev only) | `GET /api/demo/health`, `GET /api/demo/slow`, `GET /api/demo/failure`, `GET /api/demo/status`, `GET /api/demo/mode`, `PATCH /api/demo/mode` |

---

## Testing

Run backend integration tests (uses an isolated in-memory MongoDB instance via `mongodb-memory-server`):
```bash
npm --prefix server test
```

Build the frontend for production verification:
```bash
npm --prefix client run build
```

See [docs/testing.md](docs/testing.md) for the test checklist and latest verification status.

---

<!-- ## Screenshots

*Add genuine screenshots captured from your running local instance before submitting:*
- Login Page
- Dashboard Overview
- Service Registry & Service Details (Response-Time Chart)
- Alerts (Deduplicated Occurrence Count)
- Incident Details (Recommendation, Timeline & Recovery Verification)
- Analytics & Postmortems

--- -->

## Limitations

- Notifications and escalations are **in-app only** (no SMS, WhatsApp, Slack, or email delivery).
- Service monitoring supports HTTP/HTTPS health endpoints (no synthetic browser checks or log ingestion).
- Error-rate threshold is intentionally omitted because no real error-rate telemetry source is connected to demo HTTP probes.
- Demo endpoints live inside the backend process for local demonstration and should be disabled in production (`ALLOW_DEMO_ENDPOINTS=false`).
- Demo simulator state is held in memory and resets when the server restarts.

## Future Improvements

- Real email/Slack/webhook notification adapters.
- Multi-region probes and quorum-based outage confirmation.
- On-call rotation schedules and escalation policies per service.
- Exportable PDF/Markdown postmortem reports.
- Automated Playwright end-to-end UI tests in CI.

## AI Development Tools

- ChatGPT: development guidance, debugging and code explanations.
- GitHub Copilot: selected code improvements and reliability fixes.
- Code0: architecture, validation, latency and RBAC reviews.
- Actual Code0 activities are documented in [docs/code0-activity-log.md](docs/code0-activity-log.md).
