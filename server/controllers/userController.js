const User = require('../models/User');
const Incident = require('../models/Incident');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { ACTIVE_INCIDENT_STATUSES, ROLES } = require('../utils/constants');

let adminMutationQueue = Promise.resolve();

const withAdminMutationLock = (operation) => {
  const result = adminMutationQueue.then(operation, operation);
  adminMutationQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
};

const isLastActiveAdminRemoval = async (user, changes) => {
  const removesAdminRole =
    user.role === ROLES.ADMIN &&
    changes.role !== undefined &&
    changes.role !== ROLES.ADMIN;
  const deactivatesAdmin =
    user.role === ROLES.ADMIN &&
    user.active &&
    changes.active !== undefined &&
    !Boolean(changes.active);

  if (!removesAdminRole && !deactivatesAdmin) return false;

  const activeAdminCount = await User.countDocuments({ role: ROLES.ADMIN, active: true });
  return activeAdminCount <= 1;
};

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

  if (role === ROLES.ADMIN) {
    throw new ApiError(403, 'Admin role assignment is not permitted.');
  }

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
  const user = await withAdminMutationLock(async () => {
    const target = await User.findById(req.params.id);
    if (!target) {
      throw new ApiError(404, 'Team member not found.');
    }

    if (role === ROLES.ADMIN && target.role !== ROLES.ADMIN) {
      throw new ApiError(403, 'Admin role assignment is not permitted.');
    }

    if (
      String(target._id) === String(req.user._id) &&
      role !== undefined &&
      role !== ROLES.ADMIN
    ) {
      throw new ApiError(403, 'You cannot remove your own admin role.');
    }

    if (await isLastActiveAdminRemoval(target, { role, active })) {
      throw new ApiError(409, 'The last active admin account cannot be deactivated or demoted.');
    }

    if (name !== undefined) target.name = name;
    if (role !== undefined) target.role = role;
    if (Array.isArray(skills)) {
      target.skills = skills.map((s) => String(s).trim()).filter(Boolean);
    }
    if (availability !== undefined) target.availability = availability;
    if (jobTitle !== undefined) target.jobTitle = jobTitle;
    if (department !== undefined) target.department = department;
    if (active !== undefined) target.active = Boolean(active);
    if (password) target.password = password;

    await target.save();
    return target;
  });

  res.status(200).json({ success: true, data: user });
});

const deleteUser = asyncHandler(async (req, res) => {
  const user = await withAdminMutationLock(async () => {
    if (String(req.params.id) === String(req.user._id)) {
      throw new ApiError(400, 'You cannot deactivate your own account.');
    }

    const target = await User.findById(req.params.id);
    if (!target) {
      throw new ApiError(404, 'Team member not found.');
    }

    if (await isLastActiveAdminRemoval(target, { active: false })) {
      throw new ApiError(409, 'The last active admin account cannot be deactivated.');
    }

    target.active = false;
    await target.save();
    return target;
  });

  res.status(200).json({ success: true, message: 'Team member deactivated.', data: user });
});

module.exports = { listUsers, createUser, updateUser, deleteUser };
