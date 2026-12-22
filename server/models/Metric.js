const mongoose = require('mongoose');
const { SERVICE_STATUS } = require('../utils/constants');

const metricSchema = new mongoose.Schema(
  {
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    status: {
      type: String,
      enum: [SERVICE_STATUS.HEALTHY, SERVICE_STATUS.DEGRADED, SERVICE_STATUS.DOWN],
      required: true,
    },
    statusCode: {
      type: Number,
      default: null,
    },
    responseTime: {
      type: Number,
      default: null,
    },
    errorMessage: {
      type: String,
      default: '',
    },
    trigger: {
      type: String,
      enum: ['scheduled', 'manual', 'recovery_verification'],
      default: 'scheduled',
    },
    checkedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false }
);

metricSchema.index({ service: 1, checkedAt: -1 });
metricSchema.index({ checkedAt: -1 });

module.exports = mongoose.model('Metric', metricSchema);
