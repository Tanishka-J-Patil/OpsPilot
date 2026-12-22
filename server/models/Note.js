const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema(
  {
    incident: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    content: {
      type: String,
      required: [true, 'Note content is required'],
      trim: true,
      maxlength: [2000, 'Note cannot exceed 2000 characters'],
    },
  },
  { timestamps: true }
);

noteSchema.index({ incident: 1, createdAt: -1 });

module.exports = mongoose.model('Note', noteSchema);
