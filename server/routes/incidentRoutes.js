const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { ROLES, SEVERITIES, INCIDENT_STATUS } = require('../utils/constants');
const incidentController = require('../controllers/incidentController');

const router = express.Router();

router.use(protect);

router.get('/', incidentController.listIncidents);

router.post(
  '/',
  authorize(ROLES.ADMIN),
  [
    body('title').trim().notEmpty().withMessage('Incident title is required.').isLength({ max: 160 }),
    body('description').trim().notEmpty().withMessage('Incident description is required.'),
    body('service').isMongoId().withMessage('Valid affected service ID is required.'),
    body('severity').optional().isIn(SEVERITIES).withMessage('Severity must be P1, P2, P3, or P4.'),
    body('assignedTo').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid assignee ID.'),
  ],
  validate,
  incidentController.createIncident
);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid incident ID.')],
  validate,
  incidentController.getIncidentById
);

router.get(
  '/:id/recommendations',
  [param('id').isMongoId().withMessage('Invalid incident ID.')],
  validate,
  incidentController.getRecommendations
);

router.patch(
  '/:id/assign',
  authorize(ROLES.ADMIN),
  [
    param('id').isMongoId().withMessage('Invalid incident ID.'),
    body('engineerId').isMongoId().withMessage('Valid engineerId is required.'),
  ],
  validate,
  incidentController.assignIncident
);

router.patch(
  '/:id/status',
  authorize(ROLES.ADMIN, ROLES.ENGINEER),
  [
    param('id').isMongoId().withMessage('Invalid incident ID.'),
    body('status')
      .isIn(Object.values(INCIDENT_STATUS))
      .withMessage('Invalid incident status.'),
    body('reason').optional().trim().isLength({ max: 500 }),
  ],
  validate,
  incidentController.updateIncidentStatus
);

router.post(
  '/:id/notes',
  authorize(ROLES.ADMIN, ROLES.ENGINEER),
  [
    param('id').isMongoId().withMessage('Invalid incident ID.'),
    body('content')
      .trim()
      .notEmpty()
      .withMessage('Note content is required.')
      .isLength({ max: 2000 }),
  ],
  validate,
  incidentController.addNote
);

router.get(
  '/:id/timeline',
  [param('id').isMongoId().withMessage('Invalid incident ID.')],
  validate,
  incidentController.getTimeline
);

router.post(
  '/:id/resolve',
  authorize(ROLES.ADMIN, ROLES.ENGINEER),
  [
    param('id').isMongoId().withMessage('Invalid incident ID.'),
    body('resolutionNotes')
      .trim()
      .isLength({ min: 5 })
      .withMessage('Resolution notes must be at least 5 characters.'),
  ],
  validate,
  incidentController.resolveIncident
);

router.post(
  '/:id/postmortem',
  authorize(ROLES.ADMIN, ROLES.ENGINEER),
  [
    param('id').isMongoId().withMessage('Invalid incident ID.'),
    body('summary').trim().notEmpty().withMessage('Summary is required.'),
    body('rootCause').trim().notEmpty().withMessage('Root cause is required.'),
    body('impact').trim().notEmpty().withMessage('Impact is required.'),
    body('resolution').trim().notEmpty().withMessage('Resolution is required.'),
    body('preventiveActions').optional().isArray(),
  ],
  validate,
  incidentController.createPostmortem
);

module.exports = router;
