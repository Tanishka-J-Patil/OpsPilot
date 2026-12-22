const Service = require('../models/Service');
const Metric = require('../models/Metric');
const Alert = require('../models/Alert');
const Incident = require('../models/Incident');
const Runbook = require('../models/Runbook');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { validateMonitoringTarget } = require('../utils/urlValidator');
const { checkServiceHealth } = require('../services/monitorService');
const { SERVICE_STATUS } = require('../utils/constants');

const listServices = asyncHandler(async (req, res) => {
  const { status, environment, category, search, page = 1, limit = 50 } = req.query;
  const filter = {};

  if (status) filter.status = status;
  if (environment) filter.environment = environment;
  if (category) filter.category = { $regex: category, $options: 'i' };
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { url: { $regex: search, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const skip = (pageNum - 1) * limitNum;

  const [services, total] = await Promise.all([
    Service.find(filter)
      .populate('owner', 'name email jobTitle')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Service.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: services,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
});

const getServiceById = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id).populate(
    'owner',
    'name email jobTitle availability skills'
  );
  if (!service) {
    throw new ApiError(404, 'Service not found.');
  }

  const [recentMetrics, activeAlerts, recentIncidents, runbooks, uptimeAgg] = await Promise.all([
    Metric.find({ service: service._id }).sort({ checkedAt: -1 }).limit(30).lean(),
    Alert.find({ service: service._id }).sort({ lastSeenAt: -1 }).limit(10).lean(),
    Incident.find({ service: service._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('assignedTo', 'name email')
      .lean(),
    Runbook.find({ service: service._id }).sort({ updatedAt: -1 }).lean(),
    Metric.aggregate([
      { $match: { service: service._id } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          upCount: {
            $sum: {
              $cond: [{ $in: ['$status', [SERVICE_STATUS.HEALTHY, SERVICE_STATUS.DEGRADED]] }, 1, 0],
            },
          },
          avgResponseTime: { $avg: '$responseTime' },
        },
      },
    ]),
  ]);

  const stats = uptimeAgg[0] || { total: 0, upCount: 0, avgResponseTime: null };
  const uptimePercentage =
    stats.total > 0 ? Math.round((stats.upCount / stats.total) * 10000) / 100 : null;

  res.status(200).json({
    success: true,
    data: {
      service,
      metrics: recentMetrics.reverse(),
      recentAlerts: activeAlerts,
      recentIncidents,
      runbooks,
      stats: {
        totalChecks: stats.total,
        uptimePercentage,
        avgResponseTimeMs: stats.avgResponseTime ? Math.round(stats.avgResponseTime) : null,
      },
    },
  });
});

const createService = asyncHandler(async (req, res) => {
  const {
    name,
    description,
    url,
    environment,
    owner,
    category,
    tags,
    expectedResponseTime,
    monitoringInterval,
    latencyThreshold,
    monitoringEnabled,
  } = req.body;

  const { isDemo } = await validateMonitoringTarget(url);

  const service = await Service.create({
    name,
    description: description || '',
    url,
    environment: environment || 'Development',
    owner: owner || null,
    category: category || 'API',
    tags: Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean) : [],
    expectedResponseTime: expectedResponseTime || 300,
    monitoringInterval: monitoringInterval || 60,
    latencyThreshold: latencyThreshold || 800,
    isDemo,
    monitoringEnabled: monitoringEnabled !== undefined ? Boolean(monitoringEnabled) : true,
  });

  await service.populate('owner', 'name email jobTitle');

  res.status(201).json({ success: true, data: service });
});

const updateService = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id);
  if (!service) {
    throw new ApiError(404, 'Service not found.');
  }

  const allowedFields = [
    'name',
    'description',
    'url',
    'environment',
    'owner',
    'category',
    'tags',
    'expectedResponseTime',
    'monitoringInterval',
    'latencyThreshold',
    'monitoringEnabled',
  ];

  if (req.body.url !== undefined && req.body.url !== service.url) {
    const { isDemo } = await validateMonitoringTarget(req.body.url);
    service.url = req.body.url;
    service.isDemo = isDemo;
  }

  for (const field of allowedFields) {
    if (field === 'url') continue;
    if (req.body[field] !== undefined) {
      if (field === 'owner') {
        service.owner = req.body.owner || null;
      } else if (field === 'tags' && Array.isArray(req.body.tags)) {
        service.tags = req.body.tags.map((t) => String(t).trim()).filter(Boolean);
      } else {
        service[field] = req.body[field];
      }
    }
  }

  await service.save();
  await service.populate('owner', 'name email jobTitle');

  res.status(200).json({ success: true, data: service });
});

const deleteService = asyncHandler(async (req, res) => {
  const service = await Service.findByIdAndDelete(req.params.id);
  if (!service) {
    throw new ApiError(404, 'Service not found.');
  }

  await Promise.all([
    Metric.deleteMany({ service: service._id }),
    Alert.deleteMany({ service: service._id }),
  ]);

  res.status(200).json({
    success: true,
    message: `Service "${service.name}" deleted.`,
  });
});

const triggerServiceCheck = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id);
  if (!service) {
    throw new ApiError(404, 'Service not found.');
  }

  const result = await checkServiceHealth(service, 'manual');
  await result.service.populate('owner', 'name email jobTitle');

  res.status(200).json({
    success: true,
    data: {
      service: result.service,
      metric: result.metric,
      status: result.status,
      alert: result.alert,
      alertGrouped: result.alertGrouped,
      incident: result.incident,
      incidentCreated: result.incidentCreated,
    },
  });
});

const getServiceMetrics = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id);
  if (!service) {
    throw new ApiError(404, 'Service not found.');
  }

  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const metrics = await Metric.find({ service: service._id })
    .sort({ checkedAt: -1 })
    .limit(limit)
    .lean();

  res.status(200).json({
    success: true,
    data: metrics.reverse(),
  });
});

module.exports = {
  listServices,
  getServiceById,
  createService,
  updateService,
  deleteService,
  triggerServiceCheck,
  getServiceMetrics,
};
