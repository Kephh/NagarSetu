import express from 'express';
import User from '../models/User.js';
import Incident from '../models/Incident.js';
import { protect } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';

const router = express.Router();

function tenantScope(req) {
  return {
    $or: [
      { tenantId: req.tenantId },
      { tenantId: { $exists: false } },
      { tenantId: null },
    ],
  };
}

// GET /api/users/search?q=NS-10001 or q=John — for tagging dialog
router.get('/search', protect, async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) return res.json({ users: [] });

    const query = q.trim();
    const filter = { ...tenantScope(req) };

    // Check if query looks like a readable ID (NS-XXXXX)
    if (/^NS-\d+$/i.test(query)) {
      filter.readableId = query.toUpperCase();
    } else if (/^\+91/.test(query)) {
      // Phone search
      filter.phone = query;
    } else {
      // Name search
      filter.name = { $regex: query, $options: 'i' };
    }

    const users = await User.find(filter)
      .limit(10)
      .select('readableId name phone role karma.tier avatar')
      .lean();

    res.json({ users });
  } catch (error) { next(error); }
});

router.get('/:id/profile', async (req, res, next) => {
  try {
    const user = await User.findOne({ _id: req.params.id, ...tenantScope(req) }).select('name karma.tier karma.points role joinedAt postCount');
    if (!user) throw new AppError('User not found', 404);
    const recentPosts = await Incident.find({ poster: user._id, ...tenantScope(req), isAnonymous: false, isHidden: false })
      .sort({ createdAt: -1 }).limit(10)
      .select('title category severity areaName confirmCount disputeCount status createdAt');
    res.json({ user, recentPosts });
  } catch (error) { next(error); }
});

// GET /api/users/my-posts
router.get('/my-posts', protect, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, view = 'active' } = req.query;
    const p = Math.max(1, parseInt(page));
    const l = Math.min(50, Math.max(1, parseInt(limit)));
    
    const filter = { poster: req.user._id, ...tenantScope(req) };
    if (view === 'history') {
      filter.status = { $in: ['closed', 'verified'] };
    } else {
      filter.status = { $nin: ['closed', 'verified'] };
    }

    const [posts, total] = await Promise.all([
      Incident.find(filter).sort({ createdAt: -1 }).skip((p - 1) * l).limit(l),
      Incident.countDocuments(filter),
    ]);
    res.json({ posts, pagination: { page: p, limit: l, total, pages: Math.ceil(total / l) } });
  } catch (error) { next(error); }
});
// GET /api/users/followed — Incidents the user is following
router.get('/followed', protect, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const p = Math.max(1, parseInt(page));
    const l = Math.min(50, Math.max(1, parseInt(limit)));

    const filter = {
      followers: req.user._id,
      ...tenantScope(req),
      isHidden: false,
      isArchived: { $ne: true },
    };
    if (status) filter.status = status;

    const [incidents, total] = await Promise.all([
      Incident.find(filter)
        .sort({ updatedAt: -1 })
        .skip((p - 1) * l)
        .limit(l)
        .select('title category severity effectiveSeverity status areaName confirmCount disputeCount followerCount isUrgent createdAt updatedAt sla')
        .lean(),
      Incident.countDocuments(filter),
    ]);

    res.json({
      incidents,
      pagination: { page: p, limit: l, total, pages: Math.ceil(total / l) },
    });
  } catch (error) { next(error); }
});

export default router;
