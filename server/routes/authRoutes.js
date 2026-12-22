const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const authController = require('../controllers/authController');

const router = express.Router();

router.post(
  '/login',
  [
    body('email').isEmail().withMessage('Please provide a valid email address.'),
    body('password').notEmpty().withMessage('Password is required.'),
  ],
  validate,
  authController.login
);

router.post(
  '/register',
  [
    body('name').trim().notEmpty().withMessage('Name is required.').isLength({ max: 100 }),
    body('email').isEmail().withMessage('Please provide a valid email address.'),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters long.'),
  ],
  validate,
  authController.register
);

router.get('/me', protect, authController.getMe);

router.patch(
  '/profile',
  protect,
  [
    body('name').optional().trim().notEmpty().withMessage('Name cannot be empty.'),
    body('availability')
      .optional()
      .isIn(['available', 'busy', 'offline'])
      .withMessage('Availability must be available, busy, or offline.'),
    body('skills').optional().isArray().withMessage('Skills must be an array of strings.'),
  ],
  validate,
  authController.updateProfile
);

module.exports = router;
