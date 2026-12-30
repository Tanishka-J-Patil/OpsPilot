process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-for-opspilot-32chars';
process.env.ALLOW_DEMO_ENDPOINTS = 'true';
process.env.DEMO_SLOW_DELAY_MS = '250';
process.env.ESCALATION_TIMEOUT_MINUTES = '1';

const fs = require('fs');
const http = require('http');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const env = require('../config/env');
const app = require('../app');
const User = require('../models/User');
const Service = require('../models/Service');
const Alert = require('../models/Alert');
const Incident = require('../models/Incident');
const Notification = require('../models/Notification');
const { _resetDemoMode } = require('../controllers/demoController');
const { runEscalationCheck } = require('../services/escalationService');
const {
  createOrAttachIncidentFromAlert,
  notifyAdmins,
} = require('../services/incidentService');
const logger = require('../utils/logger');
const { ALERT_TYPES, ROLES } = require('../utils/constants');

let mongoServer;
let httpServer;
let baseUrl;

let adminToken;
let engineerToken;
let viewerToken;
let engineerUser;
let otherEngineerUser;
let demoServiceId;
let createdIncidentId;

const createReliabilityTestAlert = (service, alertType, title) =>
  Alert.create({
    service: service._id,
    alertType,
    severity: 'P1',
    title,
    description: `${title} description`,
    fingerprint: `${service._id}:${alertType}`,
  });

const detectLocalMongod = () => {
  if (process.env.MONGOMS_SYSTEM_BINARY && fs.existsSync(process.env.MONGOMS_SYSTEM_BINARY)) {
    return process.env.MONGOMS_SYSTEM_BINARY;
  }
  const candidates = [
    'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe',
    'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe',
    '/usr/bin/mongod',
    '/opt/homebrew/bin/mongod',
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
};

beforeAll(async () => {
  const systemBinary = detectLocalMongod();
  mongoServer = await MongoMemoryServer.create(
    systemBinary ? { binary: { systemBinary } } : undefined
  );
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);

  // Start ephemeral HTTP server so real HTTP health checks can hit /api/demo/*
  await new Promise((resolve) => {
    httpServer = http.createServer(app);
    httpServer.listen(0, '127.0.0.1', () => {
      const { port } = httpServer.address();
      baseUrl = `http://127.0.0.1:${port}`;
      env.ALLOWED_DEMO_ORIGINS = [baseUrl];
      resolve();
    });
  });

  // Seed test users
  await User.create({
    name: 'Test Admin',
    email: 'admin@test.dev',
    password: 'Password@123',
    role: ROLES.ADMIN,
    jobTitle: 'DevOps Lead',
    skills: ['devops', 'api'],
    availability: 'available',
  });

  engineerUser = await User.create({
    name: 'Priya Engineer',
    email: 'priya@test.dev',
    password: 'Password@123',
    role: ROLES.ENGINEER,
    jobTitle: 'Backend Engineer',
    skills: ['payments', 'api'],
    availability: 'available',
  });

  otherEngineerUser = await User.create({
    name: 'Busy Engineer',
    email: 'busy@test.dev',
    password: 'Password@123',
    role: ROLES.ENGINEER,
    jobTitle: 'Infra Engineer',
    skills: ['database'],
    availability: 'busy',
  });

  await User.create({
    name: 'Test Viewer',
    email: 'viewer@test.dev',
    password: 'Password@123',
    role: ROLES.VIEWER,
    jobTitle: 'Engineering Manager',
  });

  const adminLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@test.dev', password: 'Password@123' });
  adminToken = adminLogin.body.token;

  const engLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'priya@test.dev', password: 'Password@123' });
  engineerToken = engLogin.body.token;

  const viewerLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'viewer@test.dev', password: 'Password@123' });
  viewerToken = viewerLogin.body.token;
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
});

describe('1. Authentication & Role-Based Access Control', () => {
  test('rejects invalid login credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.dev', password: 'WrongPassword' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('returns current user on GET /api/auth/me with valid token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('admin@test.dev');
    expect(res.body.user.password).toBeUndefined();
  });

  test('rejects unauthenticated access to protected routes', async () => {
    const res = await request(app).get('/api/services');
    expect(res.status).toBe(401);
  });

  test('blocks Viewer and Engineer from creating services', async () => {
    const payload = {
      name: 'Unauthorized Service',
      url: `${baseUrl}/api/demo/health`,
      environment: 'Development',
    };

    const viewerRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send(payload);
    expect(viewerRes.status).toBe(403);

    const engRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${engineerToken}`)
      .send(payload);
    expect(engRes.status).toBe(403);
  });

  test('blocks an admin from promoting another user to admin', async () => {
    const res = await request(app)
      .patch(`/api/users/${engineerUser._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: ROLES.ADMIN });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('Admin role assignment');

    const unchanged = await User.findById(engineerUser._id);
    expect(unchanged.role).toBe(ROLES.ENGINEER);
  });

  test('blocks an admin from creating another admin', async () => {
    const res = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Unauthorized Admin',
        email: 'unauthorized-admin@test.dev',
        password: 'Password@123',
        role: ROLES.ADMIN,
      });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('Admin role assignment');

    const created = await User.findOne({ email: 'unauthorized-admin@test.dev' });
    expect(created).toBeNull();
  });

  test('blocks an admin from removing their own admin role', async () => {
    const admin = await User.findOne({ email: 'admin@test.dev' });
    const res = await request(app)
      .patch(`/api/users/${admin._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: ROLES.ENGINEER });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('own admin role');

    const unchanged = await User.findById(admin._id);
    expect(unchanged.role).toBe(ROLES.ADMIN);
  });

  test('blocks deactivation of the last active admin', async () => {
    const admin = await User.findOne({ email: 'admin@test.dev' });
    const updateRes = await request(app)
      .patch(`/api/users/${admin._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ active: false });

    expect(updateRes.status).toBe(409);
    expect(updateRes.body.success).toBe(false);
    expect(updateRes.body.message).toContain('last active admin');

    const deleteRes = await request(app)
      .delete(`/api/users/${admin._id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(deleteRes.status).toBe(400);
    expect(deleteRes.body.success).toBe(false);
    expect(deleteRes.body.message).toContain('own account');

    const unchanged = await User.findById(admin._id);
    expect(unchanged.active).toBe(true);
  });

  test('serializes concurrent admin deactivation requests', async () => {
    const temporaryAdmins = await User.create([
      {
        name: 'Temporary Admin One',
        email: 'temporary-admin-one@test.dev',
        password: 'Password@123',
        role: ROLES.ADMIN,
      },
      {
        name: 'Temporary Admin Two',
        email: 'temporary-admin-two@test.dev',
        password: 'Password@123',
        role: ROLES.ADMIN,
      },
    ]);

    try {
      const responses = await Promise.all(
        temporaryAdmins.map((admin) =>
          request(app)
            .patch(`/api/users/${admin._id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ active: false })
        )
      );

      expect(responses.every((res) => res.status === 200)).toBe(true);
      const remainingAdmins = await User.countDocuments({ role: ROLES.ADMIN, active: true });
      expect(remainingAdmins).toBe(1);
    } finally {
      await User.deleteMany({
        email: { $in: ['temporary-admin-one@test.dev', 'temporary-admin-two@test.dev'] },
      });
    }
  });
});

describe('2. Service Registry & SSRF Validation', () => {
  test('rejects private/internal/metadata URLs and non-HTTP schemes', async () => {
    const badUrls = [
      'http://169.254.169.254/latest/meta-data/',
      'http://127.0.0.1:8080/internal-admin',
      'http://192.168.1.10/status',
      'http://localhost:5000/api/users',
      'ftp://example.com/health',
    ];

    for (const url of badUrls) {
      const res = await request(app)
        .post('/api/services')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Bad Service', url });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    }
  });

  test('allows Admin to register an explicitly allowed local demo service', async () => {
    const res = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Demo Payments API',
        description: 'Controllable demo service for automated test',
        url: `${baseUrl}/api/demo/status`,
        environment: 'Development',
        owner: engineerUser._id,
        category: 'Payments',
        tags: ['payments', 'api'],
        latencyThreshold: 120,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.isDemo).toBe(true);
    demoServiceId = res.body.data._id;
  });
});

describe('3. Monitoring Engine, Alert Grouping & Incident Creation', () => {
  test('records healthy status when demo endpoint returns HTTP 200 quickly', async () => {
    _resetDemoMode('healthy');
    const res = await request(app)
      .post(`/api/services/${demoServiceId}/check`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('healthy');
    expect(res.body.data.metric.statusCode).toBe(200);
    expect(res.body.data.alert).toBeNull();
  });

  test('detects degraded status when response time exceeds latency threshold', async () => {
    _resetDemoMode('slow');
    const res = await request(app)
      .post(`/api/services/${demoServiceId}/check`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('degraded');
    expect(res.body.data.alert.alertType).toBe('HIGH_LATENCY');
  });

  test('detects failure, creates alert and incident, and groups duplicate alerts', async () => {
    _resetDemoMode('failure');

    const first = await request(app)
      .post(`/api/services/${demoServiceId}/check`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(first.status).toBe(200);
    expect(first.body.data.status).toBe('down');
    expect(first.body.data.alert.alertType).toBe('SERVICE_DOWN');
    expect(first.body.data.alertGrouped).toBe(false);
    expect(first.body.data.incidentCreated).toBe(true);
    createdIncidentId = first.body.data.incident._id;

    // Trigger failure again — must group alert and NOT create a second active incident
    const second = await request(app)
      .post(`/api/services/${demoServiceId}/check`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(second.status).toBe(200);
    expect(second.body.data.alertGrouped).toBe(true);
    expect(second.body.data.alert.occurrenceCount).toBe(2);
    expect(second.body.data.incidentCreated).toBe(false);

    const activeIncidents = await Incident.countDocuments({
      service: demoServiceId,
      isActive: true,
    });
    expect(activeIncidents).toBe(1);

    const downAlerts = await Alert.find({
      service: demoServiceId,
      alertType: 'SERVICE_DOWN',
    });
    expect(downAlerts).toHaveLength(1);
    expect(downAlerts[0].occurrenceCount).toBe(2);
  });
});

describe('4. Recommendations, Assignment, Transitions & Recovery Verification', () => {
  test('ranks owner with matching skills and availability highest', async () => {
    const res = await request(app)
      .get(`/api/incidents/${createdIncidentId}/recommendations`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
    const top = res.body.data[0];
    expect(String(top.engineer._id)).toBe(String(engineerUser._id));
    expect(top.score).toBe(100); // +50 owner + 30 skills + 20 available - 0 active
    expect(res.body.data[1].engineer._id).toBe(String(otherEngineerUser._id));
  });

  test('assigns incident to recommended engineer and sends notification', async () => {
    const engAttempt = await request(app)
      .patch(`/api/incidents/${createdIncidentId}/assign`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ engineerId: engineerUser._id });
    expect(engAttempt.status).toBe(403);

    const adminAssign = await request(app)
      .patch(`/api/incidents/${createdIncidentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ engineerId: engineerUser._id });

    expect(adminAssign.status).toBe(200);
    expect(String(adminAssign.body.data.assignedTo._id)).toBe(String(engineerUser._id));

    const notif = await Notification.findOne({
      recipient: engineerUser._id,
      incident: createdIncidentId,
      type: 'assignment',
    });
    expect(notif).not.toBeNull();
  });

  test('enforces valid status transitions and blocks direct RESOLVED status change', async () => {
    // Cannot jump directly from OPEN to CLOSED
    const invalidJump = await request(app)
      .patch(`/api/incidents/${createdIncidentId}/status`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ status: 'CLOSED' });
    expect(invalidJump.status).toBe(400);

    // Cannot set RESOLVED via PATCH /status
    const directResolve = await request(app)
      .patch(`/api/incidents/${createdIncidentId}/status`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ status: 'RESOLVED' });
    expect(directResolve.status).toBe(400);

    // Valid: OPEN -> ACKNOWLEDGED -> INVESTIGATING
    const ack = await request(app)
      .patch(`/api/incidents/${createdIncidentId}/status`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ status: 'ACKNOWLEDGED' });
    expect(ack.status).toBe(200);
    expect(ack.body.data.acknowledgedAt).toBeTruthy();

    const inv = await request(app)
      .patch(`/api/incidents/${createdIncidentId}/status`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ status: 'INVESTIGATING' });
    expect(inv.status).toBe(200);
    expect(inv.body.data.status).toBe('INVESTIGATING');
  });

  test('adds investigation note and records timeline event', async () => {
    const noteRes = await request(app)
      .post(`/api/incidents/${createdIncidentId}/notes`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ content: 'Identified simulated HTTP 500 mode on demo endpoint.' });
    expect(noteRes.status).toBe(201);

    const timelineRes = await request(app)
      .get(`/api/incidents/${createdIncidentId}/timeline`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(timelineRes.status).toBe(200);
    const actions = timelineRes.body.data.map((e) => e.action);
    expect(actions).toContain('Incident Created');
    expect(actions).toContain('Engineer Assigned');
    expect(actions).toContain('Investigation Note Added');
  });

  test('blocks resolution while service is still failing', async () => {
    _resetDemoMode('failure');
    const res = await request(app)
      .post(`/api/incidents/${createdIncidentId}/resolve`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ resolutionNotes: 'Attempting resolve before service recovery.' });

    expect(res.status).toBe(409);
    expect(res.body.verified).toBe(false);
    expect(res.body.verification.status).toBe('down');
  });

  test('blocks postmortem creation before incident is resolved', async () => {
    const res = await request(app)
      .post(`/api/incidents/${createdIncidentId}/postmortem`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({
        summary: 'Premature postmortem',
        rootCause: 'Unknown',
        impact: 'Service down',
        resolution: 'Pending',
      });

    expect(res.status).toBe(400);
  });

  test('allows resolution after service recovers and verifies healthy', async () => {
    _resetDemoMode('healthy');
    const res = await request(app)
      .post(`/api/incidents/${createdIncidentId}/resolve`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ resolutionNotes: 'Restored demo endpoint to healthy mode and verified HTTP 200.' });

    expect(res.status).toBe(200);
    expect(res.body.verified).toBe(true);
    expect(res.body.data.status).toBe('RESOLVED');
    expect(res.body.data.recoveryVerified).toBe(true);
  });

  test('creates postmortem for resolved incident and exposes analytics', async () => {
    const pmRes = await request(app)
      .post(`/api/incidents/${createdIncidentId}/postmortem`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({
        summary: 'Simulated outage on Demo Payments API',
        rootCause: 'Controlled demo endpoint was switched to failure mode.',
        impact: 'Demo health checks returned HTTP 500 during the test window.',
        resolution: 'Restored demo endpoint to healthy mode and passed recovery check.',
        preventiveActions: ['Add alert grouping validation', 'Review escalation timeouts'],
      });
    expect(pmRes.status).toBe(201);

    const analyticsRes = await request(app)
      .get('/api/analytics/overview')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.services.total).toBe(1);
    expect(analyticsRes.body.data.reliability.hasMetrics).toBe(true);
  });

  test('escalates unacknowledged P1/P2 incident past cutoff time', async () => {
    const service = await Service.findById(demoServiceId);
    const oldIncident = await Incident.create({
      incidentId: 'INC-9999',
      title: 'Unacknowledged P1 outage',
      description: 'Test escalation incident',
      service: service._id,
      severity: 'P1',
      status: 'OPEN',
      createdAt: new Date(Date.now() - 10 * 60 * 1000),
    });

    const outcome = await runEscalationCheck();
    expect(outcome.escalated).toBeGreaterThanOrEqual(1);

    const updated = await Incident.findById(oldIncident._id);
    expect(updated.escalated).toBe(true);
    expect(updated.escalatedAt).toBeTruthy();

    const adminEscNotif = await Notification.findOne({
      incident: oldIncident._id,
      type: 'escalation',
    });
    expect(adminEscNotif).not.toBeNull();
  });
});

describe('8. Incident reliability', () => {
  test('handles concurrent incident creation without duplicates or duplicate admin notifications', async () => {
    const service = await Service.create({
      name: `Concurrent incident test ${Date.now()}`,
      description: 'Concurrent incident reliability test',
      url: 'http://127.0.0.1/concurrent',
      environment: 'Production',
    });
    const firstAlert = await createReliabilityTestAlert(
      service,
      ALERT_TYPES.SERVICE_DOWN,
      'Concurrent outage'
    );
    const secondAlert = await createReliabilityTestAlert(
      service,
      ALERT_TYPES.HTTP_ERROR,
      'Concurrent HTTP failure'
    );

    const outcomes = await Promise.all([
      createOrAttachIncidentFromAlert({ service, alert: firstAlert }),
      createOrAttachIncidentFromAlert({ service, alert: secondAlert }),
    ]);

    const incidents = await Incident.find({
      service: service._id,
      isActive: true,
    });
    expect(incidents).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.created)).toHaveLength(1);

    const notifications = await Notification.find({
      incident: incidents[0]._id,
      type: 'incident_created',
    });
    expect(notifications).toHaveLength(1);
  });

  test('keeps an incident when admin notification fails and logs the failure', async () => {
    const service = await Service.create({
      name: `Notification failure test ${Date.now()}`,
      description: 'Notification failure reliability test',
      url: 'http://127.0.0.1/notification-failure',
      environment: 'Production',
    });
    const alert = await createReliabilityTestAlert(
      service,
      ALERT_TYPES.SERVICE_DOWN,
      'Notification failure outage'
    );
    const insertManySpy = jest
      .spyOn(Notification, 'insertMany')
      .mockRejectedValueOnce(new Error('notification unavailable'));
    const loggerSpy = jest.spyOn(logger, 'error').mockImplementation(() => {});

    try {
      const outcome = await createOrAttachIncidentFromAlert({ service, alert });

      expect(outcome.created).toBe(true);
      expect(await Incident.findById(outcome.incident._id)).not.toBeNull();
      expect(loggerSpy).toHaveBeenCalledWith(
        'Failed to notify admins about new incident',
        expect.objectContaining({
          incidentId: String(outcome.incident._id),
          message: 'notification unavailable',
        })
      );
    } finally {
      insertManySpy.mockRestore();
      loggerSpy.mockRestore();
    }
  });

  test('does not recreate incident-created notifications on repeated helper calls', async () => {
    const service = await Service.create({
      name: `Notification dedupe test ${Date.now()}`,
      description: 'Notification dedupe reliability test',
      url: 'http://127.0.0.1/notification-dedupe',
      environment: 'Production',
    });
    const alert = await createReliabilityTestAlert(
      service,
      ALERT_TYPES.SERVICE_DOWN,
      'Notification dedupe outage'
    );
    const outcome = await createOrAttachIncidentFromAlert({ service, alert });

    await notifyAdmins({
      type: 'incident_created',
      title: `New ${outcome.incident.severity} Incident: ${outcome.incident.incidentId}`,
      message: `${service.name}: ${outcome.incident.title}`,
      incidentId: outcome.incident._id,
    });

    const notifications = await Notification.find({
      incident: outcome.incident._id,
      type: 'incident_created',
    });
    expect(notifications).toHaveLength(1);
  });
});
