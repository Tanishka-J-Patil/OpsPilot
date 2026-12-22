const Incident = require('../models/Incident');
const env = require('../config/env');
const { INCIDENT_STATUS } = require('../utils/constants');
const { logIncidentEvent, notifyAdmins } = require('./incidentService');
const logger = require('../utils/logger');

let isEscalationRunning = false;

const runEscalationCheck = async () => {
  if (isEscalationRunning) {
    return { skipped: true, escalated: 0 };
  }

  isEscalationRunning = true;
  let escalatedCount = 0;
  try {
    const cutoff = new Date(Date.now() - env.ESCALATION_TIMEOUT_MINUTES * 60 * 1000);
    const candidates = await Incident.find({
      status: INCIDENT_STATUS.OPEN,
      severity: { $in: ['P1', 'P2'] },
      escalated: false,
      createdAt: { $lte: cutoff },
    }).populate('service', 'name');

    for (const incident of candidates) {
      incident.escalated = true;
      incident.escalatedAt = new Date();
      await incident.save();

      await logIncidentEvent({
        incidentId: incident._id,
        actor: null,
        action: 'Incident Escalated',
        details: `Incident was not acknowledged within ${env.ESCALATION_TIMEOUT_MINUTES} minute(s) and has been escalated to DevOps Lead.`,
        metadata: { timeoutMinutes: env.ESCALATION_TIMEOUT_MINUTES },
      });

      await notifyAdmins({
        type: 'escalation',
        title: `ESCALATED ${incident.severity}: ${incident.incidentId}`,
        message: `${incident.service?.name || 'Service'} incident has remained unacknowledged for over ${env.ESCALATION_TIMEOUT_MINUTES} minutes.`,
        incidentId: incident._id,
      });

      escalatedCount += 1;
    }

    if (escalatedCount > 0) {
      logger.info(`Escalated ${escalatedCount} unacknowledged incident(s).`);
    }
  } catch (err) {
    logger.error('Escalation check failed', { message: err.message });
  } finally {
    isEscalationRunning = false;
  }

  return { skipped: false, escalated: escalatedCount };
};

module.exports = { runEscalationCheck };
