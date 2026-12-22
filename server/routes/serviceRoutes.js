const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { ROLES, ENVIRONMENTS } = require('../utils/constants');
const serviceController = require('../controllers/serviceController');

const router = express.Router();

router.use(protect);

router.get('/', serviceController.listServices);

router.post(
  '/',
  authorize(ROLES.ADMIN),
  [
    body('name').trim().notEmpty().withMessage('Service name is required.').isLength({ max: 100 }),
    body('url').trim().notEmpty().withMessage('Service URL is required.'),
    body('environment')
      .optional()
      .isIn(ENVIRONMENTS)
      .withMessage(`Environment must be one of: ${ENVIRONMENTS.join(', ')}.`),
    body('owner').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid owner ID.'),
    body('expectedResponseTime')
      .optional()
      .isInt({ min: 10, max: 60000 })
      .withMessage('Expected response time must be between 10 and 60000 ms.'),
    body('monitoringInterval')
      .optional()
      .isInt({ min: 15, max: 3600 })
      .withMessage('Monitoring interval must be between 15 and 3600 seconds.'),
    body('latencyThreshold')
      .optional()
      .isInt({ min: 50, max: 60000 })
      .withMessage('Latency threshold must be between 50 and 60000 ms.'),
    body('tags').optional().isArray().withMessage('Tags must be an array of strings.'),
  ],
  validate,
  serviceController.createService
);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid service ID.')],
  validate,
  serviceController.getServiceById
);

router.patch(
  '/:id',
  authorize(ROLES.ADMIN),
  [
    param('id').isMongoId().withMessage('Invalid service ID.'),
    body('name').optional().trim().notEmpty().withMessage('Service name cannot be empty.'),
    body('url').optional().trim().notEmpty().withMessage('Service URL cannot be empty.'),
    body('environment').optional().isIn(ENVIRONMENTS).withMessage('Invalid environment.'),
    body('owner').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid owner ID.'),
    body('expectedResponseTime').optional().isInt({ min: 10, max: 60000 }),
    body('monitoringInterval').optional().isInt({ min: 15, max: 3600 }),
    body('latencyThreshold').optional().isInt({ min: 50, max: 60000 }),
  ],
  validate,
  serviceController.updateService
);

router.delete(
  '/:id',
  authorize(ROLES.ADMIN),
  [param('id').isMongoId().withMessage('Invalid service ID.')],
  validate,
  serviceController.deleteService
);

router.post(
  '/:id/check',
  authorize(ROLES.ADMIN, ROLES.ENGINEER),
  [param('id').isMongoId().withMessage('Invalid service ID.')],
  validate,
  serviceController.triggerServiceCheck
);

router.get(
  '/:id/metrics',
  [param('id').isMongoId().withMessage('Invalid service ID.')],
  validate,
  serviceController.getServiceMetrics
);

module.exports = router;
