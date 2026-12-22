const env = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Service = require('../models/Service');
const Runbook = require('../models/Runbook');
const { ROLES } = require('../utils/constants');
const logger = require('../utils/logger');

const DEMO_PORT = env.PORT || 5000;
const BASE_DEMO_URL = `http://localhost:${DEMO_PORT}/api/demo`;

const seedUsers = [
  {
    name: 'Aarav Mehta',
    email: 'admin@opspilot.dev',
    password: 'Admin@12345',
    role: ROLES.ADMIN,
    jobTitle: 'DevOps Lead',
    department: 'Site Reliability',
    skills: ['devops', 'incident-response', 'monitoring', 'api'],
    availability: 'available',
  },
  {
    name: 'Priya Nair',
    email: 'priya@opspilot.dev',
    password: 'Engineer@12345',
    role: ROLES.ENGINEER,
    jobTitle: 'Senior Backend Engineer',
    department: 'Core Platform',
    skills: ['payments', 'api', 'node', 'demo'],
    availability: 'available',
  },
  {
    name: 'Arjun Verma',
    email: 'arjun@opspilot.dev',
    password: 'Engineer@12345',
    role: ROLES.ENGINEER,
    jobTitle: 'Security & Auth Engineer',
    department: 'Identity',
    skills: ['auth', 'oauth', 'security', 'api'],
    availability: 'available',
  },
  {
    name: 'Maya Kapoor',
    email: 'maya@opspilot.dev',
    password: 'Engineer@12345',
    role: ROLES.ENGINEER,
    jobTitle: 'Infrastructure Engineer',
    department: 'Messaging & Data',
    skills: ['notifications', 'latency', 'mongodb', 'database'],
    availability: 'busy',
  },
  {
    name: 'Rohan Desai',
    email: 'manager@opspilot.dev',
    password: 'Viewer@12345',
    role: ROLES.VIEWER,
    jobTitle: 'Engineering Manager',
    department: 'Engineering Leadership',
    skills: ['reliability', 'reporting'],
    availability: 'available',
  },
];

const runSeed = async () => {
  await connectDB(env.MONGODB_URI);

  const userMap = {};
  for (const data of seedUsers) {
    let user = await User.findOne({ email: data.email });
    if (!user) {
      user = await User.create(data);
      logger.info(`Created demo user: ${user.email} (${user.role})`);
    } else {
      logger.info(`Demo user already exists: ${user.email}`);
    }
    userMap[data.email] = user;
  }

  const demoServices = [
    {
      name: 'Demo Payments API (Controllable)',
      description:
        'Controlled local demo endpoint (/api/demo/status). Switch its mode between healthy, slow, and failure from Settings to demonstrate live detection, incident creation, and recovery verification.',
      url: `${BASE_DEMO_URL}/status`,
      environment: 'Development',
      owner: userMap['priya@opspilot.dev']._id,
      category: 'Payments',
      tags: ['demo', 'payments', 'api', 'controllable'],
      expectedResponseTime: 150,
      monitoringInterval: 60,
      latencyThreshold: 800,
      isDemo: true,
      monitoringEnabled: true,
    },
    {
      name: 'Demo Auth Health Probe',
      description:
        'Controlled local demo endpoint (/api/demo/health) that returns HTTP 200 to simulate a healthy authentication service.',
      url: `${BASE_DEMO_URL}/health`,
      environment: 'Development',
      owner: userMap['arjun@opspilot.dev']._id,
      category: 'Auth',
      tags: ['demo', 'auth', 'oauth', 'health'],
      expectedResponseTime: 120,
      monitoringInterval: 60,
      latencyThreshold: 700,
      isDemo: true,
      monitoringEnabled: true,
    },
    {
      name: 'Demo Notifications Slow Probe',
      description:
        'Controlled local demo endpoint (/api/demo/slow) that injects an intentional delay to simulate degraded high-latency behavior.',
      url: `${BASE_DEMO_URL}/slow`,
      environment: 'Development',
      owner: userMap['maya@opspilot.dev']._id,
      category: 'Notifications',
      tags: ['demo', 'notifications', 'latency'],
      expectedResponseTime: 300,
      monitoringInterval: 120,
      latencyThreshold: 800,
      isDemo: true,
      monitoringEnabled: true,
    },
  ];

  const serviceMap = {};
  for (const data of demoServices) {
    let service = await Service.findOne({ name: data.name, environment: data.environment });
    if (!service) {
      service = await Service.create(data);
      logger.info(`Created demo service: ${service.name}`);
    } else {
      logger.info(`Demo service already exists: ${service.name}`);
    }
    serviceMap[data.name] = service;
  }

  const runbooks = [
    {
      title: 'Service Down / HTTP 5xx Recovery Playbook',
      description:
        'Standard triage steps when a monitored service returns HTTP 5xx errors or fails connectivity checks.',
      service: serviceMap['Demo Payments API (Controllable)']._id,
      category: 'Availability',
      troubleshootingSteps: [
        'Verify the latest health-check status code and error message on the Service Details page.',
        'Check recent deployments, configuration changes, or dependency outages.',
        'Confirm whether downstream databases or external APIs are reachable.',
        'Review application logs for uncaught exceptions or connection pool exhaustion.',
      ],
      recoveryInstructions: [
        'Roll back the offending deployment or restore the failing dependency.',
        'For the local demo service, switch the Demo Control mode back to "healthy" on Settings.',
        'Wait for a clean response and run Recovery Verification inside the Incident Details page.',
        'Document root cause and follow-up actions in a postmortem after resolution.',
      ],
      createdBy: userMap['admin@opspilot.dev']._id,
      updatedBy: userMap['admin@opspilot.dev']._id,
    },
    {
      title: 'High Latency / Degraded Response Triage',
      description:
        'Investigation checklist when response times exceed the configured latency threshold.',
      service: serviceMap['Demo Notifications Slow Probe']._id,
      category: 'Performance',
      troubleshootingSteps: [
        'Inspect the response-time chart on Service Details to determine when latency spiked.',
        'Identify slow database queries, missing indexes, or blocking synchronous calls.',
        'Check CPU, memory utilization, and outbound network latency.',
        'Determine if traffic volume spiked abnormally.',
      ],
      recoveryInstructions: [
        'Optimize slow queries, scale horizontally, or enable caching where safe.',
        'Monitor consecutive health checks until latency stays below the configured threshold.',
        'Verify recovery on the incident before marking it resolved.',
      ],
      createdBy: userMap['admin@opspilot.dev']._id,
      updatedBy: userMap['admin@opspilot.dev']._id,
    },
    {
      title: 'Authentication Service Health Verification',
      description:
        'Checklist for verifying token validation and login availability during identity incidents.',
      service: serviceMap['Demo Auth Health Probe']._id,
      category: 'Auth',
      troubleshootingSteps: [
        'Verify the /health endpoint returns HTTP 200 within expected latency.',
        'Check JWT signing secret configuration and key rotation timestamps.',
        'Confirm database connectivity for user lookup queries.',
      ],
      recoveryInstructions: [
        'Restore valid configuration or restart unhealthy auth instances.',
        'Re-test login flow and confirm recovery verification passes.',
      ],
      createdBy: userMap['admin@opspilot.dev']._id,
      updatedBy: userMap['admin@opspilot.dev']._id,
    },
  ];

  for (const data of runbooks) {
    const existing = await Runbook.findOne({ title: data.title });
    if (!existing) {
      await Runbook.create(data);
      logger.info(`Created runbook: ${data.title}`);
    } else {
      logger.info(`Runbook already exists: ${data.title}`);
    }
  }

  logger.info('Seed completed successfully.');
  logger.info('Demo login credentials (local demo only):');
  logger.info('  Admin:    admin@opspilot.dev    / Admin@12345');
  logger.info('  Engineer: priya@opspilot.dev    / Engineer@12345');
  logger.info('  Engineer: arjun@opspilot.dev    / Engineer@12345');
  logger.info('  Engineer: maya@opspilot.dev     / Engineer@12345');
  logger.info('  Viewer:   manager@opspilot.dev  / Viewer@12345');

  await disconnectDB();
};

runSeed().catch(async (err) => {
  logger.error('Seed failed', { message: err.message });
  await disconnectDB();
  process.exit(1);
});
