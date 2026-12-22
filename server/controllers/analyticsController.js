const asyncHandler = require('../utils/asyncHandler');
const {
  getOverviewAnalytics,
  getServiceAnalytics,
  getEngineerAnalytics,
} = require('../services/analyticsService');

const overview = asyncHandler(async (req, res) => {
  const data = await getOverviewAnalytics();
  res.status(200).json({ success: true, data });
});

const services = asyncHandler(async (req, res) => {
  const data = await getServiceAnalytics();
  res.status(200).json({ success: true, data });
});

const engineers = asyncHandler(async (req, res) => {
  const data = await getEngineerAnalytics();
  res.status(200).json({ success: true, data });
});

module.exports = { overview, services, engineers };
