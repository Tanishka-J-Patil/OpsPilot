const env = require('../config/env');
const ApiError = require('../utils/ApiError');

// Controlled in-memory state ONLY for local development demonstration.
let currentDemoMode = 'healthy';

const DEMO_DISCLAIMER =
  'Development/demo endpoint for testing OpsPilot monitoring. Not a production service.';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const demoHealth = (req, res) => {
  res.status(200).json({
    demo: true,
    endpoint: '/api/demo/health',
    status: 'healthy',
    message: 'Demo service is operating normally.',
    note: DEMO_DISCLAIMER,
    timestamp: new Date().toISOString(),
  });
};

const demoSlow = async (req, res) => {
  const delayMs = env.DEMO_SLOW_DELAY_MS;
  await sleep(delayMs);
  res.status(200).json({
    demo: true,
    endpoint: '/api/demo/slow',
    status: 'degraded',
    delayMs,
    message: `Demo service responded after an intentional ${delayMs}ms delay.`,
    note: DEMO_DISCLAIMER,
    timestamp: new Date().toISOString(),
  });
};

const demoFailure = (req, res) => {
  res.status(500).json({
    demo: true,
    endpoint: '/api/demo/failure',
    status: 'down',
    message: 'Simulated HTTP 500 failure from demo service.',
    note: DEMO_DISCLAIMER,
    timestamp: new Date().toISOString(),
  });
};

const demoDynamicStatus = async (req, res) => {
  if (currentDemoMode === 'failure') {
    return demoFailure(req, res);
  }
  if (currentDemoMode === 'slow') {
    return demoSlow(req, res);
  }
  return demoHealth(req, res);
};

const getDemoMode = (req, res) => {
  res.status(200).json({
    success: true,
    demo: true,
    mode: currentDemoMode,
    slowDelayMs: env.DEMO_SLOW_DELAY_MS,
    endpoints: {
      status: '/api/demo/status',
      health: '/api/demo/health',
      slow: '/api/demo/slow',
      failure: '/api/demo/failure',
    },
    note: DEMO_DISCLAIMER,
  });
};

const setDemoMode = (req, res, next) => {
  const { mode } = req.body;
  if (!['healthy', 'slow', 'failure'].includes(mode)) {
    return next(new ApiError(400, 'Mode must be one of: healthy, slow, failure.'));
  }
  currentDemoMode = mode;
  res.status(200).json({
    success: true,
    demo: true,
    mode: currentDemoMode,
    message: `Demo service mode updated to "${currentDemoMode}".`,
    note: DEMO_DISCLAIMER,
  });
};

const getCurrentDemoMode = () => currentDemoMode;
const _resetDemoMode = (mode = 'healthy') => {
  currentDemoMode = mode;
};

module.exports = {
  demoHealth,
  demoSlow,
  demoFailure,
  demoDynamicStatus,
  getDemoMode,
  setDemoMode,
  getCurrentDemoMode,
  _resetDemoMode,
};
