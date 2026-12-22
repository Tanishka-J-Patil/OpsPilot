const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { ROLES } = require('../utils/constants');
const runbookController = require('../controllers/runbookController');

const router = express.Router();

router.use(protect);

router.get('/', runbookController.listRunbooks);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid runbook ID.')],
  validate,
  runbookController.getRunbookById
);

router.post(
  '/',
  authorize(ROLES.ADMIN),
  [
    body('title').trim().notEmpty().withMessage('Runbook title is required.').isLength({ max: 140 }),
    body('description').trim().notEmpty().withMessage('Description is required.'),
    body('service').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid service ID.'),
    body('troubleshootingSteps').optional().isArray(),
    body('recoveryInstructions').optional().isArray(),
  ],
  validate,
  runbookController.createRunbook
);

router.patch(
  '/:id',
  authorize(ROLES.ADMIN),
  [
    param('id').isMongoId().withMessage('Invalid runbook ID.'),
    body('title').optional().trim().notEmpty().withMessage('Title cannot be empty.'),
    body('service').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid service ID.'),
  ],
  validate,
  runbookController.updateRunbook
);

router.delete(
  '/:id',
  authorize(ROLES.ADMIN),
  [param('id').isMongoId().withMessage('Invalid runbook ID.')],
  validate,
  runbookController.deleteRunbook
);

module.exports = router;
