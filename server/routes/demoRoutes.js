const express = require('express');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { protect, authorize } = require('../middleware/auth');
const { ROLES } = require('../utils/constants');
const demoController = require('../controllers/demoController');

const router = express.Router();

const ensureDemoEnabled = (req, res, next) => {
  if (!env.ALLOW_DEMO_ENDPOINTS) {
    return next(
      new ApiError(404, 'Demo monitoring endpoints are disabled in this environment.')
    );
  }
  next();
};

router.use(ensureDemoEnabled);

// Publicly reachable demo health probes for the monitoring engine
router.get('/health', demoController.demoHealth);
router.get('/slow', demoController.demoSlow);
router.get('/failure', demoController.demoFailure);
router.get('/status', demoController.demoDynamicStatus);

// Mode inspection and switching (authenticated)
router.get('/mode', protect, demoController.getDemoMode);
router.patch('/mode', protect, authorize(ROLES.ADMIN), demoController.setDemoMode);

module.exports = router;
