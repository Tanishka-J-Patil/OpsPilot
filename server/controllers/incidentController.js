const Incident = require('../models/Incident');
const IncidentEvent = require('../models/IncidentEvent');
const Note = require('../models/Note');
const Postmortem = require('../models/Postmortem');
const Service = require('../models/Service');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Runbook = require('../models/Runbook');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const {
  ALLOWED_TRANSITIONS,
  INCIDENT_STATUS,
  SERVICE_STATUS,
  ROLES,
} = require('../utils/constants');
const { generateIncidentId, logIncidentEvent } = require('../services/incidentService');
const { rankEngineersForService } = require('../services/recommendationService');
const { checkServiceHealth } = require('../services/monitorService');

const listIncidents = asyncHandler(async (req, res) => {
  const { status, severity, service, assignedTo, escalated, search, page = 1, limit = 25 } = req.query;
  const filter = {};

  if (status === 'active') {
    filter.isActive = true;
  } else if (status) {
    filter.status = status;
  }
  if (severity) filter.severity = severity;
  if (service) filter.service = service;
  if (assignedTo === 'me') {
    filter.assignedTo = req.user._id;
  } else if (assignedTo === 'unassigned') {
    filter.assignedTo = null;
  } else if (assignedTo) {
    filter.assignedTo = assignedTo;
  }
  if (escalated === 'true') filter.escalated = true;
  if (search) {
    filter.$or = [
      { incidentId: { $regex: search, $options: 'i' } },
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [incidents, total] = await Promise.all([
    Incident.find(filter)
      .populate('service', 'name environment status category')
      .populate('assignedTo', 'name email jobTitle')
      .populate('recommendedEngineer', 'name email jobTitle')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Incident.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: incidents,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
});

const createIncident = asyncHandler(async (req, res) => {
  const { title, description, service: serviceId, severity, assignedTo } = req.body;

  const service = await Service.findById(serviceId);
  if (!service) {
    throw new ApiError(404, 'Affected service not found.');
  }

  const recommendations = await rankEngineersForService(service);
  const topRecommendation = recommendations[0] || null;
  const incidentId = await generateIncidentId();

  let assignee = null;
  if (assignedTo) {
    assignee = await User.findById(assignedTo);
    if (!assignee || !assignee.active) {
      throw new ApiError(400, 'Selected assignee does not exist or is inactive.');
    }
  }

  const incident = await Incident.create({
    incidentId,
    title,
    description,
    service: service._id,
    severity: severity || 'P2',
    status: INCIDENT_STATUS.OPEN,
    createdBy: req.user._id,
    assignedTo: assignee ? assignee._id : null,
    recommendedEngineer: topRecommendation ? topRecommendation.engineer._id : null,
    recommendationScore: topRecommendation ? topRecommendation.score : null,
    recommendationReasons: topRecommendation ? topRecommendation.reasons : [],
  });

  await logIncidentEvent({
    incidentId: incident._id,
    actor: req.user,
    action: 'Incident Created',
    details: `Manually created ${incident.severity} incident for ${service.name}.`,
  });

  if (assignee) {
    await logIncidentEvent({
      incidentId: incident._id,
      actor: req.user,
      action: 'Engineer Assigned',
      details: `Assigned to ${assignee.name}.`,
    });
    await Notification.create({
      recipient: assignee._id,
      type: 'assignment',
      title: `Assigned Incident ${incident.incidentId}`,
      message: `${req.user.name} assigned you to "${incident.title}".`,
      incident: incident._id,
    });
  }

  await incident.populate([
    { path: 'service', select: 'name environment status category' },
    { path: 'assignedTo', select: 'name email jobTitle' },
    { path: 'recommendedEngineer', select: 'name email jobTitle' },
  ]);

  res.status(201).json({ success: true, data: incident });
});

const getIncidentById = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id)
    .populate('service', 'name description url environment status category latencyThreshold isDemo owner')
    .populate('assignedTo', 'name email jobTitle availability skills')
    .populate('recommendedEngineer', 'name email jobTitle availability skills')
    .populate('createdBy', 'name email')
    .populate('recoveryCheckMetric')
    .populate({
      path: 'relatedAlerts',
      options: { sort: { lastSeenAt: -1 } },
    });

  if (!incident) {
    throw new ApiError(404, 'Incident not found.');
  }

  const [notes, timeline, postmortem, recommendations, runbooks] = await Promise.all([
    Note.find({ incident: incident._id })
      .populate('author', 'name email role jobTitle')
      .sort({ createdAt: -1 })
      .lean(),
    IncidentEvent.find({ incident: incident._id }).sort({ createdAt: 1 }).lean(),
    Postmortem.findOne({ incident: incident._id })
      .populate('authoredBy', 'name email')
      .lean(),
    incident.service ? rankEngineersForService(incident.service) : Promise.resolve([]),
    incident.service
      ? Runbook.find({
          $or: [{ service: incident.service._id }, { service: null }],
        })
          .sort({ service: -1, updatedAt: -1 })
          .lean()
      : Promise.resolve([]),
  ]);

  res.status(200).json({
    success: true,
    data: {
      incident,
      notes,
      timeline,
      postmortem,
      recommendations,
      runbooks,
    },
  });
});

const getRecommendations = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id).populate('service');
  if (!incident) {
    throw new ApiError(404, 'Incident not found.');
  }

  const recommendations = await rankEngineersForService(incident.service);
  res.status(200).json({ success: true, data: recommendations });
});

const assignIncident = asyncHandler(async (req, res) => {
  const { engineerId } = req.body;
  const incident = await Incident.findById(req.params.id).populate('service', 'name');
  if (!incident) {
    throw new ApiError(404, 'Incident not found.');
  }

  if (incident.status === INCIDENT_STATUS.CLOSED) {
    throw new ApiError(400, 'Cannot reassign a closed incident.');
  }

  const engineer = await User.findById(engineerId);
  if (!engineer || !engineer.active) {
    throw new ApiError(404, 'Engineer not found or inactive.');
  }
  if (![ROLES.ENGINEER, ROLES.ADMIN].includes(engineer.role)) {
    throw new ApiError(400, 'Incidents can only be assigned to Engineers or Admins.');
  }

  const prevAssignee = incident.assignedTo;
  incident.assignedTo = engineer._id;
  await incident.save();

  await logIncidentEvent({
    incidentId: incident._id,
    actor: req.user,
    action: prevAssignee ? 'Engineer Reassigned' : 'Engineer Assigned',
    details: `Assigned to ${engineer.name} (${engineer.jobTitle || engineer.role}).`,
    metadata: { engineerId: engineer._id },
  });

  await Notification.create({
    recipient: engineer._id,
    type: 'assignment',
    title: `Assigned Incident ${incident.incidentId}`,
    message: `${req.user.name} assigned you to "${incident.title}" (${incident.severity}).`,
    incident: incident._id,
  });

  await incident.populate([
    { path: 'assignedTo', select: 'name email jobTitle availability skills' },
    { path: 'recommendedEngineer', select: 'name email jobTitle' },
    { path: 'service', select: 'name environment status' },
  ]);

  res.status(200).json({ success: true, data: incident });
});

const updateIncidentStatus = asyncHandler(async (req, res) => {
  const { status: nextStatus, reason } = req.body;
  const incident = await Incident.findById(req.params.id);
  if (!incident) {
    throw new ApiError(404, 'Incident not found.');
  }

  if (nextStatus === INCIDENT_STATUS.RESOLVED) {
    throw new ApiError(
      400,
      'Incidents cannot be resolved via direct status change. Use the Resolve endpoint with resolution notes and recovery verification.'
    );
  }

  // Engineers may only update incidents assigned to them (unless admin)
  if (
    req.user.role === ROLES.ENGINEER &&
    (!incident.assignedTo || String(incident.assignedTo) !== String(req.user._id))
  ) {
    throw new ApiError(403, 'You can only update the status of incidents assigned to you.');
  }

  const currentStatus = incident.status;
  if (currentStatus === nextStatus) {
    throw new ApiError(400, `Incident is already in ${nextStatus} status.`);
  }

  const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new ApiError(
      400,
      `Invalid status transition from ${currentStatus} to ${nextStatus}. Allowed next states: ${
        allowed.length ? allowed.join(', ') : 'none'
      }.`
    );
  }

  incident.status = nextStatus;
  if (nextStatus === INCIDENT_STATUS.ACKNOWLEDGED && !incident.acknowledgedAt) {
    incident.acknowledgedAt = new Date();
  }
  if (nextStatus === INCIDENT_STATUS.INVESTIGATING && !incident.acknowledgedAt) {
    incident.acknowledgedAt = new Date();
  }
  if (nextStatus === INCIDENT_STATUS.MITIGATED) {
    incident.mitigatedAt = new Date();
  }
  if (nextStatus === INCIDENT_STATUS.CLOSED) {
    incident.closedAt = new Date();
  }

  await incident.save();

  await logIncidentEvent({
    incidentId: incident._id,
    actor: req.user,
    action: `Status Changed to ${nextStatus}`,
    details: reason
      ? `${currentStatus} → ${nextStatus}. Note: ${reason}`
      : `${currentStatus} → ${nextStatus}.`,
    metadata: { from: currentStatus, to: nextStatus },
  });

  await incident.populate([
    { path: 'service', select: 'name environment status' },
    { path: 'assignedTo', select: 'name email jobTitle' },
  ]);

  res.status(200).json({ success: true, data: incident });
});

const addNote = asyncHandler(async (req, res) => {
  const { content } = req.body;
  const incident = await Incident.findById(req.params.id);
  if (!incident) {
    throw new ApiError(404, 'Incident not found.');
  }

  const note = await Note.create({
    incident: incident._id,
    author: req.user._id,
    content,
  });

  await note.populate('author', 'name email role jobTitle');

  await logIncidentEvent({
    incidentId: incident._id,
    actor: req.user,
    action: 'Investigation Note Added',
    details: content.length > 140 ? `${content.slice(0, 140)}…` : content,
    metadata: { noteId: note._id },
  });

  res.status(201).json({ success: true, data: note });
});

const getTimeline = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id);
  if (!incident) {
    throw new ApiError(404, 'Incident not found.');
  }

  const events = await IncidentEvent.find({ incident: incident._id })
    .sort({ createdAt: 1 })
    .lean();

  res.status(200).json({ success: true, data: events });
});

/**
 * Resolves an incident ONLY after:
 *  1. Resolution notes are supplied
 *  2. A fresh live health check returns HEALTHY
 */
const resolveIncident = asyncHandler(async (req, res) => {
  const { resolutionNotes } = req.body;
  if (!resolutionNotes || resolutionNotes.trim().length < 5) {
    throw new ApiError(
      400,
      'Please provide meaningful resolution notes (at least 5 characters) before resolving.'
    );
  }

  const incident = await Incident.findById(req.params.id).populate('service');
  if (!incident) {
    throw new ApiError(404, 'Incident not found.');
  }

  if (
    req.user.role === ROLES.ENGINEER &&
    (!incident.assignedTo || String(incident.assignedTo) !== String(req.user._id))
  ) {
    throw new ApiError(403, 'You can only resolve incidents assigned to you.');
  }

  if ([INCIDENT_STATUS.RESOLVED, INCIDENT_STATUS.CLOSED].includes(incident.status)) {
    throw new ApiError(400, `Incident is already ${incident.status}.`);
  }

  // Perform a fresh recovery verification health check
  const checkResult = await checkServiceHealth(incident.service, 'recovery_verification');

  if (checkResult.status !== SERVICE_STATUS.HEALTHY) {
    await logIncidentEvent({
      incidentId: incident._id,
      actor: req.user,
      action: 'Recovery Verification Failed',
      details: `Fresh health check returned ${checkResult.status.toUpperCase()} (${
        checkResult.metric.statusCode ? `HTTP ${checkResult.metric.statusCode}, ` : ''
      }${checkResult.metric.responseTime ?? 'N/A'}ms). ${checkResult.metric.errorMessage || ''}`.trim(),
      metadata: {
        metricId: checkResult.metric._id,
        status: checkResult.status,
      },
    });

    return res.status(409).json({
      success: false,
      verified: false,
      message: `Cannot resolve incident: service is still ${checkResult.status.toUpperCase()}. ${
        checkResult.metric.errorMessage || 'Please restore the service and verify again.'
      }`,
      verification: {
        status: checkResult.status,
        statusCode: checkResult.metric.statusCode,
        responseTime: checkResult.metric.responseTime,
        errorMessage: checkResult.metric.errorMessage,
        checkedAt: checkResult.metric.checkedAt,
      },
    });
  }

  // Service verified healthy — allow resolution
  const now = new Date();
  incident.status = INCIDENT_STATUS.RESOLVED;
  incident.resolvedAt = now;
  if (!incident.acknowledgedAt) {
    incident.acknowledgedAt = now;
  }
  incident.resolutionNotes = resolutionNotes.trim();
  incident.recoveryVerified = true;
  incident.recoveryCheckMetric = checkResult.metric._id;
  await incident.save();

  await logIncidentEvent({
    incidentId: incident._id,
    actor: req.user,
    action: 'Recovery Verified',
    details: `Fresh health check passed (HTTP ${checkResult.metric.statusCode}, ${checkResult.metric.responseTime}ms).`,
    metadata: { metricId: checkResult.metric._id },
  });

  await logIncidentEvent({
    incidentId: incident._id,
    actor: req.user,
    action: 'Incident Resolved',
    details: `Resolution notes: ${resolutionNotes.trim()}`,
  });

  // Notify admins of resolution
  const admins = await User.find({ role: ROLES.ADMIN, active: true }).select('_id');
  if (admins.length) {
    await Notification.insertMany(
      admins.map((admin) => ({
        recipient: admin._id,
        type: 'recovery',
        title: `Incident Resolved: ${incident.incidentId}`,
        message: `${incident.service.name} verified healthy and resolved by ${req.user.name}.`,
        incident: incident._id,
      }))
    );
  }

  await incident.populate([
    { path: 'service', select: 'name environment status lastResponseTime lastCheckedAt' },
    { path: 'assignedTo', select: 'name email jobTitle' },
    { path: 'recoveryCheckMetric' },
  ]);

  res.status(200).json({
    success: true,
    verified: true,
    message: 'Recovery verified and incident resolved.',
    data: incident,
    verification: {
      status: checkResult.status,
      statusCode: checkResult.metric.statusCode,
      responseTime: checkResult.metric.responseTime,
      checkedAt: checkResult.metric.checkedAt,
    },
  });
});

const createPostmortem = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id).populate('service', 'name');
  if (!incident) {
    throw new ApiError(404, 'Incident not found.');
  }

  if (![INCIDENT_STATUS.RESOLVED, INCIDENT_STATUS.CLOSED].includes(incident.status)) {
    throw new ApiError(
      400,
      'Postmortem reports can only be created for RESOLVED or CLOSED incidents.'
    );
  }

  const existing = await Postmortem.findOne({ incident: incident._id });
  if (existing) {
    throw new ApiError(409, 'A postmortem report already exists for this incident.');
  }

  const {
    summary,
    rootCause,
    impact,
    timeline,
    resolution,
    preventiveActions,
    lessonsLearned,
    status,
  } = req.body;

  const postmortem = await Postmortem.create({
    incident: incident._id,
    summary,
    rootCause,
    impact,
    timeline: timeline || '',
    resolution,
    preventiveActions: Array.isArray(preventiveActions)
      ? preventiveActions.map((a) => String(a).trim()).filter(Boolean)
      : [],
    lessonsLearned: lessonsLearned || '',
    authoredBy: req.user._id,
    status: status || 'published',
  });

  await logIncidentEvent({
    incidentId: incident._id,
    actor: req.user,
    action: 'Postmortem Created',
    details: `Postmortem report published for ${incident.incidentId}.`,
    metadata: { postmortemId: postmortem._id },
  });

  await postmortem.populate('authoredBy', 'name email');

  res.status(201).json({ success: true, data: postmortem });
});

module.exports = {
  listIncidents,
  createIncident,
  getIncidentById,
  getRecommendations,
  assignIncident,
  updateIncidentStatus,
  addNote,
  getTimeline,
  resolveIncident,
  createPostmortem,
};
