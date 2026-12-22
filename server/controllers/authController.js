const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES } = require('../utils/constants');

const signToken = (user) => {
  if (!env.JWT_SECRET) {
    throw new ApiError(500, 'Server JWT_SECRET is not configured.');
  }
  const options = {};
  if (env.JWT_EXPIRES_IN) {
    options.expiresIn = env.JWT_EXPIRES_IN;
  }
  return jwt.sign({ id: user._id, role: user.role }, env.JWT_SECRET, options);
};

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  if (!user || !user.active) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const token = signToken(user);

  res.status(200).json({
    success: true,
    token,
    user: user.toJSON(),
  });
});

const register = asyncHandler(async (req, res) => {
  if (!env.ALLOW_PUBLIC_REGISTRATION) {
    throw new ApiError(
      403,
      'Public registration is disabled. Please ask an Admin / DevOps Lead to create your account.'
    );
  }

  const { name, email, password, skills, jobTitle } = req.body;
  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const user = await User.create({
    name,
    email,
    password,
    role: ROLES.VIEWER, // Least privilege on self-registration
    skills: Array.isArray(skills) ? skills : [],
    jobTitle: jobTitle || '',
  });

  const token = signToken(user);

  res.status(201).json({
    success: true,
    token,
    user: user.toJSON(),
  });
});

const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user.toJSON(),
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const { name, availability, skills, jobTitle, department } = req.body;
  const updates = {};

  if (name !== undefined) updates.name = name;
  if (availability !== undefined) updates.availability = availability;
  if (Array.isArray(skills)) {
    updates.skills = skills.map((s) => String(s).trim()).filter(Boolean);
  }
  if (jobTitle !== undefined) updates.jobTitle = jobTitle;
  if (department !== undefined) updates.department = department;

  const user = await User.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true,
  });

  res.status(200).json({
    success: true,
    user,
  });
});

module.exports = { login, register, getMe, updateProfile };
