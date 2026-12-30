const Incident = require('../models/Incident');
const IncidentEvent = require('../models/IncidentEvent');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { rankEngineersForService } = require('./recommendationService');
const logger = require('../utils/logger');
const {
  ALERT_TYPES,
  INCIDENT_STATUS,
  ACTIVE_INCIDENT_STATUSES,
  ROLES,
} = require('../utils/constants');

const generateIncidentId = async () => {
  const latest = await Incident.findOne({}, { incidentId: 1 })
    .sort({ createdAt: -1 })
    .lean();

  if (!latest || !latest.incidentId) {
    return 'INC-1001';
  }
  const match = latest.incidentId.match(/INC-(\d+)/);
  const nextNumber = match ? parseInt(match[1], 10) + 1 : 1001;
  return `INC-${nextNumber}`;
};

const getIncidentFingerprint = (serviceId, alertType) => {
  const group = alertType === ALERT_TYPES.HIGH_LATENCY ? 'latency' : 'availability';
  return `${serviceId}:${group}`;
};

const logIncidentEvent = async ({ incidentId, actor, action, details = '', metadata = null }) => {
  return IncidentEvent.create({
    incident: incidentId,
    actor: actor ? actor._id : null,
    actorName: actor ? actor.name : 'OpsPilot System',
    action,
    details,
    metadata,
  });
};

const notifyAdmins = async ({ type, title, message, incidentId }) => {
  const admins = await User.find({ role: ROLES.ADMIN, active: true }).select('_id');
  if (!admins.length) return;

  let existingRecipients = new Set();
  if (type === 'incident_created' && incidentId) {
    const existing = await Notification.find({
      recipient: { $in: admins.map((admin) => admin._id) },
      type,
      incident: incidentId,
    }).select('recipient');
    existingRecipients = new Set(existing.map((notification) => String(notification.recipient)));
  }

  const notifications = admins
    .filter((admin) => !existingRecipients.has(String(admin._id)))
    .map((admin) => ({
      recipient: admin._id,
      type,
      title,
      message,
      incident: incidentId || null,
    }));

  if (notifications.length) {
    await Notification.insertMany(notifications);
  }
};

/**
 * Automatically creates an incident for a qualifying alert, or attaches the alert
 * to an existing active incident for the same service problem fingerprint.
 */
const createOrAttachIncidentFromAlert = async ({ service, alert }) => {
  // Only qualify serious alerts automatically:
  // - Any outage/error/timeout alert
  // - High latency on Production, or repeated high latency (>= 2 occurrences)
  const isAvailabilityIssue = alert.alertType !== ALERT_TYPES.HIGH_LATENCY;
  const isQualifyingLatency =
    alert.alertType === ALERT_TYPES.HIGH_LATENCY &&
    (service.environment === 'Production' || alert.occurrenceCount >= 2);

  if (!isAvailabilityIssue && !isQualifyingLatency) {
    return { incident: null, created: false };
  }

  const fingerprint = getIncidentFingerprint(service._id, alert.alertType);

  let existing = await Incident.findOne({
    service: service._id,
    fingerprint,
    status: { $in: ACTIVE_INCIDENT_STATUSES },
  });

  if (existing) {
    const alertIdStr = String(alert._id);
    if (!existing.relatedAlerts.some((id) => String(id) === alertIdStr)) {
      await Incident.updateOne(
        { _id: existing._id },
        { $addToSet: { relatedAlerts: alert._id } }
      );
      await logIncidentEvent({
        incidentId: existing._id,
        actor: null,
        action: 'Alert Linked',
        details: `Linked alert "${alert.title}" (${alert.alertType}, ${alert.severity}) to existing active incident.`,
        metadata: { alertId: alert._id, alertType: alert.alertType },
      });
    }
    if (!alert.incident) {
      alert.incident = existing._id;
      await alert.save();
    }
    return { incident: existing, created: false };
  }

  const recommendations = await rankEngineersForService(service);
  const topRecommendation = recommendations[0] || null;
  const incidentId = await generateIncidentId();

  const title = isAvailabilityIssue
    ? `${service.name} is experiencing downtime (${alert.alertType.replace(/_/g, ' ')})`
    : `High latency detected on ${service.name}`;

  let incident;
  let createdIncidentId = incidentId;
  let attempts = 0;

  while (!incident && attempts < 3) {
    attempts += 1;
    try {
      incident = await Incident.create({
        incidentId: createdIncidentId,
        title,
        description: alert.description,
        service: service._id,
        severity: alert.severity,
        status: INCIDENT_STATUS.OPEN,
        fingerprint,
        recommendedEngineer: topRecommendation ? topRecommendation.engineer._id : null,
        recommendationScore: topRecommendation ? topRecommendation.score : null,
        recommendationReasons: topRecommendation ? topRecommendation.reasons : [],
        relatedAlerts: [alert._id],
      });
    } catch (err) {
      if (err.code === 11000 && err.keyPattern?.incidentId) {
        createdIncidentId = await generateIncidentId();
        continue;
      }

      // Handle concurrent creation hitting the partial unique index gracefully
      if (err.code === 11000) {
        existing = await Incident.findOne({
          service: service._id,
          fingerprint,
          status: { $in: ACTIVE_INCIDENT_STATUSES },
        });
        if (existing) {
          await Incident.updateOne(
            { _id: existing._id },
            { $addToSet: { relatedAlerts: alert._id } }
          );
          alert.incident = existing._id;
          await alert.save();
          return { incident: existing, created: false };
        }
      }
      throw err;
    }
  }

  if (!incident) {
    throw new Error('Unable to allocate a unique incident ID');
  }

  alert.incident = incident._id;
  await alert.save();

  await logIncidentEvent({
    incidentId: incident._id,
    actor: null,
    action: 'Incident Created',
    details: `Automatically created from alert "${alert.title}" (${alert.severity}).`,
    metadata: { alertId: alert._id, severity: alert.severity },
  });

  if (topRecommendation) {
    await logIncidentEvent({
      incidentId: incident._id,
      actor: null,
      action: 'Engineer Recommended',
      details: `Recommended ${topRecommendation.engineer.name} (score: ${topRecommendation.score}). Reasons: ${topRecommendation.reasons.join('; ')}.`,
      metadata: {
        recommendedEngineerId: topRecommendation.engineer._id,
        score: topRecommendation.score,
      },
    });
  }

  try {
    await notifyAdmins({
      type: 'incident_created',
      title: `New ${incident.severity} Incident: ${incident.incidentId}`,
      message: `${service.name}: ${incident.title}`,
      incidentId: incident._id,
    });
  } catch (err) {
    logger.error('Failed to notify admins about new incident', {
      incidentId: String(incident._id),
      message: err.message,
    });
  }

  return { incident, created: true };
};

module.exports = {
  generateIncidentId,
  getIncidentFingerprint,
  logIncidentEvent,
  notifyAdmins,
  createOrAttachIncidentFromAlert,
};
