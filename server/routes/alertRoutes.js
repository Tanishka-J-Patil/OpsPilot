const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { ROLES } = require('../utils/constants');
const alertController = require('../controllers/alertController');

const router = express.Router();

router.use(protect);

router.get('/', alertController.listAlerts);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid alert ID.')],
  validate,
  alertController.getAlertById
);

router.patch(
  '/:id/acknowledge',
  authorize(ROLES.ADMIN, ROLES.ENGINEER),
  [param('id').isMongoId().withMessage('Invalid alert ID.')],
  validate,
  alertController.acknowledgeAlert
);

router.patch(
  '/:id/link-incident',
  authorize(ROLES.ADMIN, ROLES.ENGINEER),
  [
    param('id').isMongoId().withMessage('Invalid alert ID.'),
    body('incidentId').isMongoId().withMessage('Valid incidentId is required.'),
  ],
  validate,
  alertController.linkAlertToIncident
);

module.exports = router;
