const Postmortem = require('../models/Postmortem');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const listPostmortems = asyncHandler(async (req, res) => {
  const postmortems = await Postmortem.find()
    .populate({
      path: 'incident',
      select: 'incidentId title severity status service createdAt resolvedAt',
      populate: { path: 'service', select: 'name environment' },
    })
    .populate('authoredBy', 'name email jobTitle')
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({ success: true, data: postmortems });
});

const getPostmortemById = asyncHandler(async (req, res) => {
  const postmortem = await Postmortem.findById(req.params.id)
    .populate({
      path: 'incident',
      populate: [
        { path: 'service', select: 'name environment category' },
        { path: 'assignedTo', select: 'name email' },
      ],
    })
    .populate('authoredBy', 'name email jobTitle');

  if (!postmortem) {
    throw new ApiError(404, 'Postmortem not found.');
  }

  res.status(200).json({ success: true, data: postmortem });
});

const updatePostmortem = asyncHandler(async (req, res) => {
  const postmortem = await Postmortem.findById(req.params.id);
  if (!postmortem) {
    throw new ApiError(404, 'Postmortem not found.');
  }

  const fields = [
    'summary',
    'rootCause',
    'impact',
    'timeline',
    'resolution',
    'preventiveActions',
    'lessonsLearned',
    'status',
  ];
  for (const field of fields) {
    if (req.body[field] !== undefined) {
      if (field === 'preventiveActions' && Array.isArray(req.body[field])) {
        postmortem.preventiveActions = req.body[field].map((a) => String(a).trim()).filter(Boolean);
      } else {
        postmortem[field] = req.body[field];
      }
    }
  }

  await postmortem.save();
  res.status(200).json({ success: true, data: postmortem });
});

module.exports = { listPostmortems, getPostmortemById, updatePostmortem };
