const Notification = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const listNotifications = asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ recipient: req.user._id })
    .populate('incident', 'incidentId title severity status')
    .sort({ createdAt: -1 })
    .limit(40)
    .lean();

  const unreadCount = notifications.filter((n) => !n.read).length;

  res.status(200).json({
    success: true,
    data: notifications,
    unreadCount,
  });
});

const markAsRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOne({
    _id: req.params.id,
    recipient: req.user._id,
  });
  if (!notification) {
    throw new ApiError(404, 'Notification not found.');
  }

  notification.read = true;
  notification.readAt = new Date();
  await notification.save();

  res.status(200).json({ success: true, data: notification });
});

const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipient: req.user._id, read: false },
    { $set: { read: true, readAt: new Date() } }
  );

  res.status(200).json({ success: true, message: 'All notifications marked as read.' });
});

module.exports = { listNotifications, markAsRead, markAllAsRead };
