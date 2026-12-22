const User = require('../models/User');
const Incident = require('../models/Incident');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { ACTIVE_INCIDENT_STATUSES } = require('../utils/constants');

const listUsers = asyncHandler(async (req, res) => {
  const { role, search, active } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (active !== undefined) filter.active = active === 'true';
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { jobTitle: { $regex: search, $options: 'i' } },
    ];
  }

  const users = await User.find(filter).sort({ role: 1, name: 1 }).lean();

  const userIds = users.map((u) => u._id);
  const workloadAgg = await Incident.aggregate([
    {
      $match: {
        assignedTo: { $in: userIds },
        status: { $in: ACTIVE_INCIDENT_STATUSES },
      },
    },
    { $group: { _id: '$assignedTo', activeIncidents: { $sum: 1 } } },
  ]);
  const workloadMap = new Map(workloadAgg.map((w) => [String(w._id), w.activeIncidents]));

  const data = users.map((u) => ({
    ...u,
    activeIncidents: workloadMap.get(String(u._id)) || 0,
  }));

  res.status(200).json({ success: true, data });
});

const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role, skills, availability, jobTitle, department } = req.body;

  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    throw new ApiError(409, 'A team member with this email already exists.');
  }

  const user = await User.create({
    name,
    email,
    password,
    role,
    skills: Array.isArray(skills) ? skills.map((s) => s.trim()).filter(Boolean) : [],
    availability: availability || 'available',
    jobTitle: jobTitle || '',
    department: department || 'Platform Engineering',
  });

  res.status(201).json({ success: true, data: user });
});

const updateUser = asyncHandler(async (req, res) => {
  const { name, role, skills, availability, jobTitle, department, active, password } = req.body;
  const user = await User.findById(req.params.id);
  if (!user) {
    throw new ApiError(404, 'Team member not found.');
  }

  if (name !== undefined) user.name = name;
  if (role !== undefined) user.role = role;
  if (Array.isArray(skills)) {
    user.skills = skills.map((s) => String(s).trim()).filter(Boolean);
  }
  if (availability !== undefined) user.availability = availability;
  if (jobTitle !== undefined) user.jobTitle = jobTitle;
  if (department !== undefined) user.department = department;
  if (active !== undefined) user.active = Boolean(active);
  if (password) user.password = password;

  await user.save();

  res.status(200).json({ success: true, data: user });
});

const deleteUser = asyncHandler(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) {
    throw new ApiError(400, 'You cannot deactivate your own account.');
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    throw new ApiError(404, 'Team member not found.');
  }

  user.active = false;
  await user.save();

  res.status(200).json({ success: true, message: 'Team member deactivated.', data: user });
});

module.exports = { listUsers, createUser, updateUser, deleteUser };
