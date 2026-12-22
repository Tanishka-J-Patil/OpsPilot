const Service = require('../models/Service');
const Metric = require('../models/Metric');
const Alert = require('../models/Alert');
const Incident = require('../models/Incident');
const User = require('../models/User');
const {
  SERVICE_STATUS,
  ALERT_STATUS,
  ACTIVE_INCIDENT_STATUSES,
  ROLES,
} = require('../utils/constants');

const roundTo = (value, decimals = 1) => {
  if (value === null || value === undefined || Number.isNaN(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const getOverviewAnalytics = async () => {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const [
    services,
    activeAlertsCount,
    openIncidentsCount,
    criticalIncidentsCount,
    allIncidentsForMtt,
    severityAgg,
    statusAgg,
    trendAgg,
    metricStats,
    recentIncidents,
    recentAlerts,
  ] = await Promise.all([
    Service.find({}, 'status').lean(),
    Alert.countDocuments({ status: { $in: [ALERT_STATUS.ACTIVE, ALERT_STATUS.ACKNOWLEDGED] } }),
    Incident.countDocuments({ status: { $in: ACTIVE_INCIDENT_STATUSES } }),
    Incident.countDocuments({
      status: { $in: ACTIVE_INCIDENT_STATUSES },
      severity: 'P1',
    }),
    Incident.find(
      {
        $or: [{ acknowledgedAt: { $ne: null } }, { resolvedAt: { $ne: null } }],
      },
      'createdAt acknowledgedAt resolvedAt'
    ).lean(),
    Incident.aggregate([
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]),
    Incident.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Incident.aggregate([
      { $match: { createdAt: { $gte: fourteenDaysAgo } } },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Metric.aggregate([
      { $match: { checkedAt: { $gte: thirtyDaysAgo } } },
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
    Incident.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('service', 'name environment')
      .populate('assignedTo', 'name email')
      .lean(),
    Alert.find()
      .sort({ lastSeenAt: -1 })
      .limit(5)
      .populate('service', 'name environment')
      .lean(),
  ]);

  const serviceCounts = {
    total: services.length,
    healthy: 0,
    degraded: 0,
    down: 0,
    unknown: 0,
  };
  for (const s of services) {
    if (serviceCounts[s.status] !== undefined) {
      serviceCounts[s.status] += 1;
    }
  }

  let ackSum = 0;
  let ackCount = 0;
  let resolveSum = 0;
  let resolveCount = 0;
  for (const inc of allIncidentsForMtt) {
    if (inc.acknowledgedAt) {
      ackSum += (new Date(inc.acknowledgedAt) - new Date(inc.createdAt)) / 60000;
      ackCount += 1;
    }
    if (inc.resolvedAt) {
      resolveSum += (new Date(inc.resolvedAt) - new Date(inc.createdAt)) / 60000;
      resolveCount += 1;
    }
  }

  const mttaMinutes = ackCount > 0 ? roundTo(ackSum / ackCount, 1) : 0;
  const mttrMinutes = resolveCount > 0 ? roundTo(resolveSum / resolveCount, 1) : 0;

  const metricSummary = metricStats[0] || { total: 0, upCount: 0, avgResponseTime: 0 };
  const uptimePercentage =
    metricSummary.total > 0
      ? roundTo((metricSummary.upCount / metricSummary.total) * 100, 2)
      : 0;
  const avgResponseTimeMs = roundTo(metricSummary.avgResponseTime || 0, 0);

  const severityMap = { P1: 0, P2: 0, P3: 0, P4: 0 };
  for (const row of severityAgg) {
    if (severityMap[row._id] !== undefined) severityMap[row._id] = row.count;
  }

  const statusDistribution = statusAgg.map((row) => ({
    status: row._id,
    count: row.count,
  }));

  const incidentsOverTime = trendAgg.map((row) => ({
    date: row._id,
    count: row.count,
  }));

  return {
    services: serviceCounts,
    alerts: {
      active: activeAlertsCount,
    },
    incidents: {
      open: openIncidentsCount,
      critical: criticalIncidentsCount,
    },
    reliability: {
      mttaMinutes,
      mttrMinutes,
      uptimePercentage,
      avgResponseTimeMs,
      hasMetrics: metricSummary.total > 0,
    },
    charts: {
      severityDistribution: Object.entries(severityMap).map(([severity, count]) => ({
        severity,
        count,
      })),
      serviceHealthDistribution: [
        { status: 'Healthy', count: serviceCounts.healthy, color: '#16a34a' },
        { status: 'Degraded', count: serviceCounts.degraded, color: '#d97706' },
        { status: 'Down', count: serviceCounts.down, color: '#dc2626' },
        { status: 'Unknown', count: serviceCounts.unknown, color: '#64748b' },
      ],
      statusDistribution,
      incidentsOverTime,
    },
    recentIncidents,
    recentAlerts,
  };
};

const getServiceAnalytics = async () => {
  const services = await Service.find()
    .populate('owner', 'name email')
    .sort({ name: 1 })
    .lean();

  const [metricAgg, incidentAgg] = await Promise.all([
    Metric.aggregate([
      {
        $group: {
          _id: '$service',
          totalChecks: { $sum: 1 },
          upChecks: {
            $sum: {
              $cond: [{ $in: ['$status', [SERVICE_STATUS.HEALTHY, SERVICE_STATUS.DEGRADED]] }, 1, 0],
            },
          },
          healthyChecks: {
            $sum: {
              $cond: [{ $eq: ['$status', SERVICE_STATUS.HEALTHY] }, 1, 0],
            },
          },
          avgResponseTime: { $avg: '$responseTime' },
          maxResponseTime: { $max: '$responseTime' },
        },
      },
    ]),
    Incident.aggregate([
      {
        $group: {
          _id: '$service',
          incidentCount: { $sum: 1 },
          activeIncidents: {
            $sum: { $cond: ['$isActive', 1, 0] },
          },
        },
      },
    ]),
  ]);

  const metricMap = new Map(metricAgg.map((m) => [String(m._id), m]));
  const incidentMap = new Map(incidentAgg.map((i) => [String(i._id), i]));

  return services.map((service) => {
    const m = metricMap.get(String(service._id));
    const inc = incidentMap.get(String(service._id));
    const totalChecks = m ? m.totalChecks : 0;
    const uptimePercentage =
      totalChecks > 0 ? roundTo((m.upChecks / totalChecks) * 100, 2) : null;

    return {
      _id: service._id,
      name: service.name,
      environment: service.environment,
      category: service.category,
      status: service.status,
      owner: service.owner,
      totalChecks,
      uptimePercentage,
      avgResponseTimeMs: m && m.avgResponseTime ? roundTo(m.avgResponseTime, 0) : null,
      maxResponseTimeMs: m && m.maxResponseTime ? roundTo(m.maxResponseTime, 0) : null,
      incidentCount: inc ? inc.incidentCount : 0,
      activeIncidents: inc ? inc.activeIncidents : 0,
    };
  });
};

const getEngineerAnalytics = async () => {
  const engineers = await User.find({
    role: { $in: [ROLES.ENGINEER, ROLES.ADMIN] },
    active: true,
  })
    .select('name email role skills availability jobTitle')
    .lean();

  const incidentAgg = await Incident.aggregate([
    { $match: { assignedTo: { $ne: null } } },
    {
      $group: {
        _id: '$assignedTo',
        totalAssigned: { $sum: 1 },
        activeAssigned: {
          $sum: { $cond: ['$isActive', 1, 0] },
        },
        resolvedCount: {
          $sum: { $cond: [{ $ne: ['$resolvedAt', null] }, 1, 0] },
        },
        avgResolveMs: {
          $avg: {
            $cond: [
              { $ne: ['$resolvedAt', null] },
              { $subtract: ['$resolvedAt', '$createdAt'] },
              null,
            ],
          },
        },
      },
    },
  ]);

  const statsMap = new Map(incidentAgg.map((i) => [String(i._id), i]));

  return engineers.map((eng) => {
    const s = statsMap.get(String(eng._id));
    return {
      _id: eng._id,
      name: eng.name,
      email: eng.email,
      role: eng.role,
      jobTitle: eng.jobTitle,
      availability: eng.availability,
      skills: eng.skills || [],
      totalAssigned: s ? s.totalAssigned : 0,
      activeAssigned: s ? s.activeAssigned : 0,
      resolvedCount: s ? s.resolvedCount : 0,
      avgResolveMinutes: s && s.avgResolveMs ? roundTo(s.avgResolveMs / 60000, 1) : null,
    };
  });
};

module.exports = {
  getOverviewAnalytics,
  getServiceAnalytics,
  getEngineerAnalytics,
};
