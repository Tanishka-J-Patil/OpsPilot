const express = require('express');
const { protect } = require('../middleware/auth');
const analyticsController = require('../controllers/analyticsController');

const router = express.Router();

router.use(protect);

router.get('/overview', analyticsController.overview);
router.get('/services', analyticsController.services);
router.get('/engineers', analyticsController.engineers);

module.exports = router;
