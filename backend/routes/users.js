import express from 'express';
import User from '../models/User.js';
import Incident from '../models/Incident.js';
import { protect } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';

const router = express.Router();

// GET /api/users/:id/profile (public)
router.get('/:id/profile', async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('name karma.tier karma.points role joinedAt postCount');
    if (!user) throw new AppError('User not found', 404);
    const recentPosts = await Incident.find({ poster: user._id, isAnonymous: false, isHidden: false })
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
    
    const filter = { poster: req.user._id };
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

export default router;
