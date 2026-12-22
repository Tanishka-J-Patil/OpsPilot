const express = require('express');
const { param } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { ROLES } = require('../utils/constants');
const postmortemController = require('../controllers/postmortemController');

const router = express.Router();

router.use(protect);

router.get('/', postmortemController.listPostmortems);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid postmortem ID.')],
  validate,
  postmortemController.getPostmortemById
);

router.patch(
  '/:id',
  authorize(ROLES.ADMIN, ROLES.ENGINEER),
  [param('id').isMongoId().withMessage('Invalid postmortem ID.')],
  validate,
  postmortemController.updatePostmortem
);

module.exports = router;
