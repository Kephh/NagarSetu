import express from 'express';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';

const router = express.Router();

// GET /api/karma/history — get user's karma change log
router.get('/history', protect, async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) throw new AppError('User not found', 404);

    const history = (user.karmaHistory || [])
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 30);

    res.json({
      karma: user.karma,
      urgency: {
        canUse: user.canUseUrgency(),
        misuseCount: user.urgency.misuseCount,
      },
      history,
    });
  } catch (error) { next(error); }
});

// GET /api/karma/leaderboard — area-based karma leaderboard
router.get('/leaderboard', async (req, res, next) => {
  try {
    const { pincode, limit = 10 } = req.query;
    const query = { isVerified: true, isBanned: false };
    if (pincode) query['location.homePincode'] = pincode;

    const leaders = await User.find(query)
      .sort({ 'karma.points': -1 })
      .limit(Math.min(parseInt(limit), 25))
      .select('name karma.points karma.tier postCount avatar');

    res.json({ leaders });
  } catch (error) { next(error); }
});

// GET /api/karma/tiers — get tier definitions (public)
router.get('/tiers', (req, res) => {
  res.json({
    tiers: [
      { id: 'new_user', label: 'New User', range: [0, 100], weight: 0.5, color: '#9C9A95' },
      { id: 'active', label: 'Active', range: [101, 250], weight: 1.0, color: '#3B82F6' },
      { id: 'trusted', label: 'Trusted', range: [251, 500], weight: 1.5, color: '#22C55E' },
      { id: 'ward_champion', label: 'Ward Champion', range: [501, 750], weight: 1.8, color: '#E8732A' },
      { id: 'civic_guardian', label: 'Civic Guardian', range: [751, 1000], weight: 2.0, color: '#D15A2B' },
    ],
  });
});

export default router;
