const mongoose = require('mongoose');

const postmortemSchema = new mongoose.Schema(
  {
    incident: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true,
      unique: true,
    },
    summary: {
      type: String,
      required: [true, 'Incident summary is required'],
      trim: true,
    },
    rootCause: {
      type: String,
      required: [true, 'Root cause is required'],
      trim: true,
    },
    impact: {
      type: String,
      required: [true, 'Impact description is required'],
      trim: true,
    },
    timeline: {
      type: String,
      default: '',
      trim: true,
    },
    resolution: {
      type: String,
      required: [true, 'Resolution summary is required'],
      trim: true,
    },
    preventiveActions: {
      type: [String],
      default: [],
    },
    lessonsLearned: {
      type: String,
      default: '',
      trim: true,
    },
    authoredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'published',
    },
  },
  { timestamps: true }
);

postmortemSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Postmortem', postmortemSchema);
