const Alert = require('../models/Alert');
const Incident = require('../models/Incident');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { ALERT_STATUS } = require('../utils/constants');
const { logIncidentEvent } = require('../services/incidentService');

const listAlerts = asyncHandler(async (req, res) => {
  const { severity, status, service, search, page = 1, limit = 25 } = req.query;
  const filter = {};

  if (severity) filter.severity = severity;
  if (status) filter.status = status;
  if (service) filter.service = service;
  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { alertType: { $regex: search, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [alerts, total] = await Promise.all([
    Alert.find(filter)
      .populate('service', 'name environment status')
      .populate('incident', 'incidentId status severity')
      .populate('acknowledgedBy', 'name email')
      .sort({ lastSeenAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Alert.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: alerts,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
});

const getAlertById = asyncHandler(async (req, res) => {
  const alert = await Alert.findById(req.params.id)
    .populate('service', 'name url environment status latencyThreshold')
    .populate('incident', 'incidentId title status severity assignedTo')
    .populate('acknowledgedBy', 'name email');

  if (!alert) {
    throw new ApiError(404, 'Alert not found.');
  }

  res.status(200).json({ success: true, data: alert });
});

const acknowledgeAlert = asyncHandler(async (req, res) => {
  const alert = await Alert.findById(req.params.id);
  if (!alert) {
    throw new ApiError(404, 'Alert not found.');
  }

  if (alert.status === ALERT_STATUS.RESOLVED) {
    throw new ApiError(400, 'Resolved alerts cannot be acknowledged.');
  }

  alert.status = ALERT_STATUS.ACKNOWLEDGED;
  alert.acknowledgedBy = req.user._id;
  alert.acknowledgedAt = new Date();
  await alert.save();

  await alert.populate([
    { path: 'service', select: 'name environment status' },
    { path: 'incident', select: 'incidentId status severity' },
    { path: 'acknowledgedBy', select: 'name email' },
  ]);

  res.status(200).json({ success: true, data: alert });
});

const linkAlertToIncident = asyncHandler(async (req, res) => {
  const { incidentId } = req.body;
  const [alert, incident] = await Promise.all([
    Alert.findById(req.params.id),
    Incident.findById(incidentId),
  ]);

  if (!alert) throw new ApiError(404, 'Alert not found.');
  if (!incident) throw new ApiError(404, 'Incident not found.');

  alert.incident = incident._id;
  await alert.save();

  if (!incident.relatedAlerts.some((id) => String(id) === String(alert._id))) {
    incident.relatedAlerts.push(alert._id);
    await incident.save();
  }

  await logIncidentEvent({
    incidentId: incident._id,
    actor: req.user,
    action: 'Alert Linked',
    details: `Linked alert "${alert.title}" (${alert.alertType}) to this incident.`,
  });

  res.status(200).json({ success: true, data: alert });
});

module.exports = {
  listAlerts,
  getAlertById,
  acknowledgeAlert,
  linkAlertToIncident,
};
