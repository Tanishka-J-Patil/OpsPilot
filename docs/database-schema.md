# OpsPilot Database Schema (MongoDB / Mongoose)

All collections live in the MongoDB database configured by `MONGODB_URI`.

## 1. `users`
- `name` (String, required)
- `email` (String, required, unique, lowercase)
- `password` (String, required, hashed with bcryptjs, `select: false`)
- `role` (`'admin' | 'engineer' | 'viewer'`, default `'viewer'`)
- `skills` (`[String]`)
- `availability` (`'available' | 'busy' | 'offline'`)
- `jobTitle`, `department` (String)
- `active` (Boolean, default `true`)
- Indexes: `{ role: 1, availability: 1 }`, unique `email`

## 2. `services`
- `name` (String, required)
- `description` (String)
- `url` (String, required)
- `environment` (`'Development' | 'Staging' | 'Production'`)
- `owner` (ObjectId → `User`)
- `category` (String), `tags` (`[String]`)
- `expectedResponseTime`, `monitoringInterval`, `latencyThreshold` (Number)
- `status` (`'healthy' | 'degraded' | 'down' | 'unknown'`)
- `lastCheckedAt` (Date), `lastResponseTime` (Number), `lastStatusCode` (Number), `lastError` (String)
- `consecutiveFailures` (Number)
- `isDemo` (Boolean), `monitoringEnabled` (Boolean)
- Indexes: unique `{ name: 1, environment: 1 }`, `{ status: 1 }`, `{ owner: 1 }`, `{ monitoringEnabled: 1 }`

## 3. `metrics`
- `service` (ObjectId → `Service`, required)
- `status` (`'healthy' | 'degraded' | 'down'`)
- `statusCode` (Number), `responseTime` (Number), `errorMessage` (String)
- `trigger` (`'scheduled' | 'manual' | 'recovery_verification'`)
- `checkedAt` (Date)
- Indexes: `{ service: 1, checkedAt: -1 }`, `{ checkedAt: -1 }`

## 4. `alerts`
- `service` (ObjectId → `Service`, required)
- `alertType` (`SERVICE_DOWN | HIGH_LATENCY | TIMEOUT | DNS_ERROR | HTTP_ERROR | CONNECTION_ERROR | REDIRECT_BLOCKED`)
- `severity` (`P1 | P2 | P3 | P4`)
- `title`, `description` (String)
- `fingerprint` (String, `${serviceId}:${alertType}`)
- `status` (`active | acknowledged | resolved`)
- `occurrenceCount` (Number, default 1)
- `firstSeenAt`, `lastSeenAt`, `acknowledgedAt`, `resolvedAt` (Date)
- `acknowledgedBy` (ObjectId → `User`)
- `incident` (ObjectId → `Incident`)
- Indexes: `{ service: 1, status: 1, lastSeenAt: -1 }`, `{ fingerprint: 1, status: 1, lastSeenAt: -1 }`, `{ severity: 1, status: 1 }`

## 5. `incidents`
- `incidentId` (String, unique, e.g. `INC-1001`)
- `title`, `description` (String)
- `service` (ObjectId → `Service`, required)
- `severity` (`P1 | P2 | P3 | P4`)
- `status` (`OPEN | ACKNOWLEDGED | INVESTIGATING | MITIGATED | RESOLVED | CLOSED`)
- `isActive` (Boolean, auto-synced in pre-save hook)
- `fingerprint` (String, nullable)
- `assignedTo`, `recommendedEngineer`, `createdBy` (ObjectId → `User`)
- `recommendationScore` (Number), `recommendationReasons` (`[String]`)
- `acknowledgedAt`, `mitigatedAt`, `resolvedAt`, `closedAt` (Date)
- `resolutionNotes` (String)
- `recoveryVerified` (Boolean), `recoveryCheckMetric` (ObjectId → `Metric`)
- `relatedAlerts` (`[ObjectId → Alert]`)
- `escalated` (Boolean), `escalatedAt` (Date)
- Indexes: partial unique `{ service: 1, fingerprint: 1 }` where `{ isActive: true, fingerprint: { $type: 'string' } }`, `{ status: 1, severity: 1, createdAt: -1 }`, `{ assignedTo: 1, status: 1 }`, `{ service: 1, createdAt: -1 }`

## 6. `incidentevents`
- `incident` (ObjectId → `Incident`, required)
- `actor` (ObjectId → `User`, nullable for system actions)
- `actorName` (String, required)
- `action` (String), `details` (String), `metadata` (Mixed)
- `createdAt` (Date)
- Indexes: `{ incident: 1, createdAt: 1 }`

## 7. `notes`
- `incident` (ObjectId → `Incident`, required)
- `author` (ObjectId → `User`, required)
- `content` (String, max 2000 chars)
- Indexes: `{ incident: 1, createdAt: -1 }`

## 8. `runbooks`
- `title`, `description`, `category` (String)
- `service` (ObjectId → `Service`, optional)
- `troubleshootingSteps`, `recoveryInstructions` (`[String]`)
- `createdBy`, `updatedBy` (ObjectId → `User`)
- Indexes: `{ service: 1 }`, `{ category: 1 }`

## 9. `postmortems`
- `incident` (ObjectId → `Incident`, unique, required)
- `summary`, `rootCause`, `impact`, `timeline`, `resolution`, `lessonsLearned` (String)
- `preventiveActions` (`[String]`)
- `authoredBy` (ObjectId → `User`)
- `status` (`'draft' | 'published'`)
- Indexes: unique `incident`, `{ createdAt: -1 }`

## 10. `notifications`
- `recipient` (ObjectId → `User`, required)
- `type` (`'escalation' | 'assignment' | 'incident_created' | 'recovery'`)
- `title`, `message` (String)
- `incident` (ObjectId → `Incident`)
- `read` (Boolean, default `false`), `readAt` (Date)
- Indexes: `{ recipient: 1, read: 1, createdAt: -1 }`
