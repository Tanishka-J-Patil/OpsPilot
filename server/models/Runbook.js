const mongoose = require('mongoose');

const runbookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Runbook title is required'],
      trim: true,
      maxlength: [140, 'Title cannot exceed 140 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      default: null,
    },
    category: {
      type: String,
      trim: true,
      default: 'General',
    },
    troubleshootingSteps: {
      type: [String],
      default: [],
    },
    recoveryInstructions: {
      type: [String],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

runbookSchema.index({ service: 1 });
runbookSchema.index({ category: 1 });

module.exports = mongoose.model('Runbook', runbookSchema);
