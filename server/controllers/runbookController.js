const Runbook = require('../models/Runbook');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const listRunbooks = asyncHandler(async (req, res) => {
  const { service, category, search } = req.query;
  const filter = {};
  if (service) filter.service = service;
  if (category) filter.category = { $regex: category, $options: 'i' };
  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  const runbooks = await Runbook.find(filter)
    .populate('service', 'name environment category')
    .populate('createdBy', 'name email')
    .populate('updatedBy', 'name email')
    .sort({ updatedAt: -1 })
    .lean();

  res.status(200).json({ success: true, data: runbooks });
});

const getRunbookById = asyncHandler(async (req, res) => {
  const runbook = await Runbook.findById(req.params.id)
    .populate('service', 'name environment category')
    .populate('createdBy', 'name email')
    .populate('updatedBy', 'name email');

  if (!runbook) {
    throw new ApiError(404, 'Runbook not found.');
  }

  res.status(200).json({ success: true, data: runbook });
});

const createRunbook = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    service,
    category,
    troubleshootingSteps,
    recoveryInstructions,
  } = req.body;

  const runbook = await Runbook.create({
    title,
    description,
    service: service || null,
    category: category || 'General',
    troubleshootingSteps: Array.isArray(troubleshootingSteps)
      ? troubleshootingSteps.map((s) => String(s).trim()).filter(Boolean)
      : [],
    recoveryInstructions: Array.isArray(recoveryInstructions)
      ? recoveryInstructions.map((s) => String(s).trim()).filter(Boolean)
      : [],
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });

  await runbook.populate([
    { path: 'service', select: 'name environment category' },
    { path: 'createdBy', select: 'name email' },
  ]);

  res.status(201).json({ success: true, data: runbook });
});

const updateRunbook = asyncHandler(async (req, res) => {
  const runbook = await Runbook.findById(req.params.id);
  if (!runbook) {
    throw new ApiError(404, 'Runbook not found.');
  }

  const fields = ['title', 'description', 'service', 'category', 'troubleshootingSteps', 'recoveryInstructions'];
  for (const field of fields) {
    if (req.body[field] !== undefined) {
      if (field === 'service') {
        runbook.service = req.body.service || null;
      } else if (['troubleshootingSteps', 'recoveryInstructions'].includes(field) && Array.isArray(req.body[field])) {
        runbook[field] = req.body[field].map((s) => String(s).trim()).filter(Boolean);
      } else {
        runbook[field] = req.body[field];
      }
    }
  }
  runbook.updatedBy = req.user._id;
  await runbook.save();

  await runbook.populate([
    { path: 'service', select: 'name environment category' },
    { path: 'createdBy', select: 'name email' },
    { path: 'updatedBy', select: 'name email' },
  ]);

  res.status(200).json({ success: true, data: runbook });
});

const deleteRunbook = asyncHandler(async (req, res) => {
  const runbook = await Runbook.findByIdAndDelete(req.params.id);
  if (!runbook) {
    throw new ApiError(404, 'Runbook not found.');
  }

  res.status(200).json({ success: true, message: 'Runbook deleted.' });
});

module.exports = {
  listRunbooks,
  getRunbookById,
  createRunbook,
  updateRunbook,
  deleteRunbook,
};
