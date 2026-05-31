import express from 'express';
import Notification from '../models/Notification.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// GET /api/notifications — Get user's notifications
router.get('/', protect, async (req, res, next) => {
  try {
    const { page = 1, limit = 30, unreadOnly } = req.query;
    const p = Math.max(1, parseInt(page));
    const l = Math.min(50, Math.max(1, parseInt(limit)));

    const filter = {
      userId: req.user._id,
      $or: [
        { tenantId: req.tenantId },
        { tenantId: { $exists: false } },
        { tenantId: null },
      ],
    };

    if (unreadOnly === 'true') {
      filter.isRead = false;
    }

    const [notifications, total] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1 })
        .skip((p - 1) * l)
        .limit(l)
        .lean(),
      Notification.countDocuments(filter),
    ]);

    res.json({
      notifications,
      pagination: { page: p, limit: l, total, pages: Math.ceil(total / l) },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/notifications/unread-count
router.get('/unread-count', protect, async (req, res, next) => {
  try {
    const count = await Notification.countDocuments({
      userId: req.user._id,
      isRead: false,
      $or: [
        { tenantId: req.tenantId },
        { tenantId: { $exists: false } },
        { tenantId: null },
      ],
    });
    res.json({ count });
  } catch (error) {
    next(error);
  }
});

// POST /api/notifications/:id/read — Mark single as read
router.post('/:id/read', protect, async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { isRead: true, readAt: new Date() },
      { new: true }
    );
    if (!notification) return res.status(404).json({ error: 'Notification not found' });
    res.json({ notification });
  } catch (error) {
    next(error);
  }
});

// POST /api/notifications/read-all — Mark all as read
router.post('/read-all', protect, async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { userId: req.user._id, isRead: false },
      { isRead: true, readAt: new Date() }
    );
    res.json({ updated: result.modifiedCount });
  } catch (error) {
    next(error);
  }
});

export default router;
