const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { ROLES } = require('../utils/constants');
const userController = require('../controllers/userController');

const router = express.Router();

router.use(protect);

router.get('/', authorize(ROLES.ADMIN, ROLES.VIEWER, ROLES.ENGINEER), userController.listUsers);

router.post(
  '/',
  authorize(ROLES.ADMIN),
  [
    body('name').trim().notEmpty().withMessage('Name is required.'),
    body('email').isEmail().withMessage('Valid email is required.'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.'),
    body('role')
      .isIn(Object.values(ROLES))
      .withMessage('Role must be admin, engineer, or viewer.'),
    body('availability')
      .optional()
      .isIn(['available', 'busy', 'offline'])
      .withMessage('Invalid availability value.'),
    body('skills').optional().isArray().withMessage('Skills must be an array.'),
  ],
  validate,
  userController.createUser
);

router.patch(
  '/:id',
  authorize(ROLES.ADMIN),
  [
    param('id').isMongoId().withMessage('Invalid user ID.'),
    body('role').optional().isIn(Object.values(ROLES)).withMessage('Invalid role.'),
    body('availability')
      .optional()
      .isIn(['available', 'busy', 'offline'])
      .withMessage('Invalid availability value.'),
    body('password')
      .optional()
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters.'),
  ],
  validate,
  userController.updateUser
);

router.delete(
  '/:id',
  authorize(ROLES.ADMIN),
  [param('id').isMongoId().withMessage('Invalid user ID.')],
  validate,
  userController.deleteUser
);

module.exports = router;
