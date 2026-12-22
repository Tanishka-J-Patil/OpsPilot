const express = require('express');
const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const serviceRoutes = require('./serviceRoutes');
const alertRoutes = require('./alertRoutes');
const incidentRoutes = require('./incidentRoutes');
const runbookRoutes = require('./runbookRoutes');
const postmortemRoutes = require('./postmortemRoutes');
const analyticsRoutes = require('./analyticsRoutes');
const notificationRoutes = require('./notificationRoutes');
const demoRoutes = require('./demoRoutes');

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'ok',
    service: 'OpsPilot API',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/services', serviceRoutes);
router.use('/alerts', alertRoutes);
router.use('/incidents', incidentRoutes);
router.use('/runbooks', runbookRoutes);
router.use('/postmortems', postmortemRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/notifications', notificationRoutes);
router.use('/demo', demoRoutes);

module.exports = router;
