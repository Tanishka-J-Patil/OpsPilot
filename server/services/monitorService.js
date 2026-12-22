const axios = require('axios');
const env = require('../config/env');
const Service = require('../models/Service');
const Metric = require('../models/Metric');
const { validateMonitoringTarget } = require('../utils/urlValidator');
const { SERVICE_STATUS, ALERT_TYPES } = require('../utils/constants');
const { createOrGroupAlert, resolveAlertsForService } = require('./alertService');
const { createOrAttachIncidentFromAlert } = require('./incidentService');
const logger = require('../utils/logger');

const MAX_SAFE_REDIRECTS = 3;

/**
 * Executes an HTTP GET request with strict SSRF validation on the initial target
 * and every redirect hop.
 */
const performSafeHttpCheck = async (targetUrl, timeoutMs) => {
  let currentUrl = targetUrl;
  let redirects = 0;

  while (redirects <= MAX_SAFE_REDIRECTS) {
    // Re-validate URL & DNS on every hop (mitigates SSRF and redirect-based bypasses)
    await validateMonitoringTarget(currentUrl);

    const start = process.hrtime.bigint();
    let response;
    try {
      response = await axios.get(currentUrl, {
        timeout: timeoutMs,
        maxRedirects: 0,
        validateStatus: () => true,
        headers: {
          'User-Agent': 'OpsPilot-Monitor/1.0',
          Accept: 'application/json, text/plain, */*',
        },
      });
    } catch (err) {
      const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
      return {
        ok: false,
        statusCode: null,
        responseTime: Math.round(elapsedMs),
        error: err,
      };
    }

    const elapsedMs = Math.round(Number(process.hrtime.bigint() - start) / 1e6);

    if ([301, 302, 303, 307, 308].includes(response.status) && response.headers.location) {
      redirects += 1;
      if (redirects > MAX_SAFE_REDIRECTS) {
        return {
          ok: false,
          statusCode: response.status,
          responseTime: elapsedMs,
          redirectError: 'Too many redirects encountered during health check.',
        };
      }
      currentUrl = new URL(response.headers.location, currentUrl).toString();
      continue;
    }

    return {
      ok: true,
      statusCode: response.status,
      responseTime: elapsedMs,
    };
  }

  return {
    ok: false,
    statusCode: null,
    responseTime: 0,
    redirectError: 'Exceeded maximum redirect count.',
  };
};

const classifyError = (err, redirectError) => {
  if (redirectError) {
    return {
      alertType: ALERT_TYPES.REDIRECT_BLOCKED,
      message: redirectError,
    };
  }
  if (err && err.statusCode === 400) {
    return {
      alertType: ALERT_TYPES.REDIRECT_BLOCKED,
      message: err.message,
    };
  }
  const code = err?.code || '';
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT' || err?.message?.toLowerCase().includes('timeout')) {
    return {
      alertType: ALERT_TYPES.TIMEOUT,
      message: `Health check timed out after ${env.HEALTH_CHECK_TIMEOUT_MS}ms.`,
    };
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return {
      alertType: ALERT_TYPES.DNS_ERROR,
      message: `DNS resolution failed (${code}).`,
    };
  }
  if (code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'EHOSTUNREACH') {
    return {
      alertType: ALERT_TYPES.CONNECTION_ERROR,
      message: `Unable to connect to service (${code}).`,
    };
  }
  return {
    alertType: ALERT_TYPES.SERVICE_DOWN,
    message: err?.message || 'Service health check failed.',
  };
};

/**
 * Checks a single service, saves its metric, updates the service state,
 * and (unless recovery_verification) triggers alerts and incidents.
 */
const checkServiceHealth = async (serviceDoc, trigger = 'manual') => {
  const service =
    typeof serviceDoc === 'string' ? await Service.findById(serviceDoc) : serviceDoc;
  if (!service) {
    throw new Error('Service not found for health check.');
  }

  const checkedAt = new Date();
  let status = SERVICE_STATUS.DOWN;
  let statusCode = null;
  let responseTime = null;
  let errorMessage = '';
  let alertType = null;

  try {
    const result = await performSafeHttpCheck(service.url, env.HEALTH_CHECK_TIMEOUT_MS);
    statusCode = result.statusCode;
    responseTime = result.responseTime;

    if (!result.ok) {
      const classified = classifyError(result.error, result.redirectError);
      alertType = classified.alertType;
      errorMessage = classified.message;
      status = SERVICE_STATUS.DOWN;
    } else if (result.statusCode >= 200 && result.statusCode < 300) {
      if (result.responseTime > service.latencyThreshold) {
        status = SERVICE_STATUS.DEGRADED;
        alertType = ALERT_TYPES.HIGH_LATENCY;
        errorMessage = `Response time ${result.responseTime}ms exceeded latency threshold of ${service.latencyThreshold}ms.`;
      } else {
        status = SERVICE_STATUS.HEALTHY;
      }
    } else {
      status = SERVICE_STATUS.DOWN;
      alertType = result.statusCode >= 500 ? ALERT_TYPES.SERVICE_DOWN : ALERT_TYPES.HTTP_ERROR;
      errorMessage = `Health endpoint returned HTTP ${result.statusCode}.`;
    }
  } catch (err) {
    const classified = classifyError(err);
    alertType = classified.alertType;
    errorMessage = classified.message;
    status = SERVICE_STATUS.DOWN;
  }

  const metric = await Metric.create({
    service: service._id,
    status,
    statusCode,
    responseTime,
    errorMessage,
    trigger,
    checkedAt,
  });

  service.status = status;
  service.lastCheckedAt = checkedAt;
  service.lastResponseTime = responseTime;
  service.lastStatusCode = statusCode;
  service.lastError = errorMessage;
  service.consecutiveFailures =
    status === SERVICE_STATUS.HEALTHY ? 0 : (service.consecutiveFailures || 0) + 1;
  await service.save();

  let generatedAlert = null;
  let alertGrouped = false;
  let generatedIncident = null;
  let incidentCreated = false;

  if (trigger !== 'recovery_verification') {
    if (status === SERVICE_STATUS.HEALTHY) {
      await resolveAlertsForService(service._id);
    } else if (alertType) {
      const title =
        status === SERVICE_STATUS.DEGRADED
          ? `High latency on ${service.name} (${responseTime}ms)`
          : `${service.name} health check failed`;

      const alertOutcome = await createOrGroupAlert({
        service,
        alertType,
        title,
        description: errorMessage,
      });
      generatedAlert = alertOutcome.alert;
      alertGrouped = alertOutcome.grouped;

      const incidentOutcome = await createOrAttachIncidentFromAlert({
        service,
        alert: generatedAlert,
      });
      generatedIncident = incidentOutcome.incident;
      incidentCreated = incidentOutcome.created;
    }
  }

  return {
    service,
    metric,
    status,
    alert: generatedAlert,
    alertGrouped,
    incident: generatedIncident,
    incidentCreated,
  };
};

let isSweepRunning = false;

/**
 * Checks all enabled services sequentially with an overlap guard.
 */
const runMonitoringSweep = async () => {
  if (isSweepRunning) {
    logger.warn('Skipping monitoring sweep because previous sweep is still running.');
    return { skipped: true, checked: 0 };
  }

  isSweepRunning = true;
  let checked = 0;
  try {
    const services = await Service.find({ monitoringEnabled: true });
    for (const service of services) {
      // Respect each service's configured monitoringInterval
      if (service.lastCheckedAt) {
        const elapsedSec = (Date.now() - new Date(service.lastCheckedAt).getTime()) / 1000;
        if (elapsedSec + 2 < service.monitoringInterval) {
          continue;
        }
      }

      try {
        await checkServiceHealth(service, 'scheduled');
        checked += 1;
      } catch (err) {
        logger.error(`Scheduled check failed for service "${service.name}"`, {
          message: err.message,
        });
      }
    }
  } finally {
    isSweepRunning = false;
  }

  return { skipped: false, checked };
};

module.exports = {
  checkServiceHealth,
  runMonitoringSweep,
  performSafeHttpCheck,
};
