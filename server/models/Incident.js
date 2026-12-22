const mongoose = require('mongoose');
const {
  INCIDENT_STATUS,
  ACTIVE_INCIDENT_STATUSES,
  SEVERITIES,
} = require('../utils/constants');

const incidentSchema = new mongoose.Schema(
  {
    incidentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Incident title is required'],
      trim: true,
      maxlength: [160, 'Title cannot exceed 160 characters'],
    },
    description: {
      type: String,
      required: [true, 'Incident description is required'],
      trim: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    severity: {
      type: String,
      enum: SEVERITIES,
      default: 'P2',
    },
    status: {
      type: String,
      enum: Object.values(INCIDENT_STATUS),
      default: INCIDENT_STATUS.OPEN,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    fingerprint: {
      type: String,
      default: null,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    recommendedEngineer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    recommendationScore: {
      type: Number,
      default: null,
    },
    recommendationReasons: {
      type: [String],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    mitigatedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    resolutionNotes: {
      type: String,
      default: '',
    },
    recoveryVerified: {
      type: Boolean,
      default: false,
    },
    recoveryCheckMetric: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Metric',
      default: null,
    },
    relatedAlerts: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Alert',
      },
    ],
    escalated: {
      type: Boolean,
      default: false,
    },
    escalatedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

incidentSchema.pre('save', function syncIsActive(next) {
  this.isActive = ACTIVE_INCIDENT_STATUSES.includes(this.status);
  next();
});

// Prevent multiple active auto-incidents for the same service + problem fingerprint
incidentSchema.index(
  { service: 1, fingerprint: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true, fingerprint: { $type: 'string' } },
  }
);
incidentSchema.index({ status: 1, severity: 1, createdAt: -1 });
incidentSchema.index({ assignedTo: 1, status: 1 });
incidentSchema.index({ service: 1, createdAt: -1 });

module.exports = mongoose.model('Incident', incidentSchema);
