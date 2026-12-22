const mongoose = require('mongoose');
const { ENVIRONMENTS, SERVICE_STATUS } = require('../utils/constants');

const serviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
      maxlength: [100, 'Service name cannot exceed 100 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    url: {
      type: String,
      required: [true, 'Service URL is required'],
      trim: true,
    },
    environment: {
      type: String,
      enum: ENVIRONMENTS,
      default: 'Development',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    category: {
      type: String,
      trim: true,
      default: 'API',
      maxlength: [60, 'Category cannot exceed 60 characters'],
    },
    tags: {
      type: [String],
      default: [],
    },
    expectedResponseTime: {
      type: Number,
      default: 300,
      min: [10, 'Expected response time must be at least 10 ms'],
      max: [60000, 'Expected response time cannot exceed 60000 ms'],
    },
    monitoringInterval: {
      type: Number,
      default: 60,
      min: [15, 'Monitoring interval must be at least 15 seconds'],
      max: [3600, 'Monitoring interval cannot exceed 3600 seconds'],
    },
    latencyThreshold: {
      type: Number,
      default: 800,
      min: [50, 'Latency threshold must be at least 50 ms'],
      max: [60000, 'Latency threshold cannot exceed 60000 ms'],
    },
    status: {
      type: String,
      enum: Object.values(SERVICE_STATUS),
      default: SERVICE_STATUS.UNKNOWN,
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    lastResponseTime: {
      type: Number,
      default: null,
    },
    lastStatusCode: {
      type: Number,
      default: null,
    },
    lastError: {
      type: String,
      default: '',
    },
    consecutiveFailures: {
      type: Number,
      default: 0,
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
    monitoringEnabled: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

serviceSchema.index({ name: 1, environment: 1 }, { unique: true });
serviceSchema.index({ status: 1 });
serviceSchema.index({ owner: 1 });
serviceSchema.index({ monitoringEnabled: 1 });

module.exports = mongoose.model('Service', serviceSchema);
