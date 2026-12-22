const Alert = require('../models/Alert');
const env = require('../config/env');
const { ALERT_STATUS, ALERT_TYPES } = require('../utils/constants');

const buildAlertFingerprint = (serviceId, alertType) => `${serviceId}:${alertType}`;

const SEVERITY_RANK = { P1: 1, P2: 2, P3: 3, P4: 4 };

const deriveSeverity = (service, alertType) => {
  const isProd = service.environment === 'Production';
  if (alertType === ALERT_TYPES.HIGH_LATENCY) {
    return isProd ? 'P2' : 'P3';
  }
  if (
    [
      ALERT_TYPES.SERVICE_DOWN,
      ALERT_TYPES.TIMEOUT,
      ALERT_TYPES.HTTP_ERROR,
      ALERT_TYPES.CONNECTION_ERROR,
      ALERT_TYPES.DNS_ERROR,
      ALERT_TYPES.REDIRECT_BLOCKED,
    ].includes(alertType)
  ) {
    return isProd ? 'P1' : 'P2';
  }
  return 'P3';
};

const createOrGroupAlert = async ({ service, alertType, title, description, severity }) => {
  const fingerprint = buildAlertFingerprint(service._id, alertType);
  const resolvedSeverity = severity || deriveSeverity(service, alertType);
  const windowMs = env.ALERT_GROUP_WINDOW_MINUTES * 60 * 1000;
  const windowStart = new Date(Date.now() - windowMs);

  const existing = await Alert.findOne({
    fingerprint,
    status: { $in: [ALERT_STATUS.ACTIVE, ALERT_STATUS.ACKNOWLEDGED] },
    lastSeenAt: { $gte: windowStart },
  }).sort({ lastSeenAt: -1 });

  if (existing) {
    existing.occurrenceCount += 1;
    existing.lastSeenAt = new Date();
    existing.description = description;
    if (SEVERITY_RANK[resolvedSeverity] < SEVERITY_RANK[existing.severity]) {
      existing.severity = resolvedSeverity;
    }
    await existing.save();
    return { alert: existing, grouped: true };
  }

  const alert = await Alert.create({
    service: service._id,
    alertType,
    severity: resolvedSeverity,
    title,
    description,
    fingerprint,
    status: ALERT_STATUS.ACTIVE,
    occurrenceCount: 1,
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
  });

  return { alert, grouped: false };
};

const resolveAlertsForService = async (serviceId) => {
  const now = new Date();
  const result = await Alert.updateMany(
    {
      service: serviceId,
      status: { $in: [ALERT_STATUS.ACTIVE, ALERT_STATUS.ACKNOWLEDGED] },
    },
    {
      $set: {
        status: ALERT_STATUS.RESOLVED,
        resolvedAt: now,
      },
    }
  );
  return result.modifiedCount || 0;
};

module.exports = {
  buildAlertFingerprint,
  deriveSeverity,
  createOrGroupAlert,
  resolveAlertsForService,
};
