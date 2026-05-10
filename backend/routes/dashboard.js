import express from 'express';
import Incident from '../models/Incident.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// GET /api/dashboard/stats — Dashboard statistics
router.get('/stats', protect, authorize('ngo', 'authority', 'admin'), async (req, res, next) => {
  try {
    const filter = { isHidden: false, isArchived: false };

    // Scope to department or area
    if (req.user.role === 'ngo' && req.user.organization?.operatingArea?.pincodes?.length) {
      filter.pincode = { $in: req.user.organization.operatingArea.pincodes };
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const [active, underReview, slaBreached, resolvedToday, total, categoryAggr, resolutionAggr, hotspotAggr] = await Promise.all([
      Incident.countDocuments({ ...filter, status: { $in: ['reported', 'under_review', 'dispatched', 'escalated', 'in_progress'] } }),
      Incident.countDocuments({ ...filter, status: 'under_review' }),
      Incident.countDocuments({ ...filter, 'sla.breached': true, status: { $nin: ['resolved', 'verified', 'closed'] } }),
      Incident.countDocuments({ ...filter, status: { $in: ['resolved', 'verified'] }, resolvedAt: { $gte: today } }),
      Incident.countDocuments(filter),
      // Aggregate by Category
      Incident.aggregate([
        { $match: filter },
        { $group: { _id: '$category', count: { $sum: 1 } } }
      ]),
      // Resolution time trend over last 7 days
      Incident.aggregate([
        { $match: { ...filter, status: { $in: ['resolved', 'verified'] }, resolvedAt: { $gte: sevenDaysAgo } } },
        { $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$resolvedAt' } },
            avgTimeHours: { $avg: '$resolutionTimeHours' },
            count: { $sum: 1 }
        }},
        { $sort: { _id: 1 } }
      ]),
      // Top hotspots (most active incidents per area)
      Incident.aggregate([
        { $match: { ...filter, status: { $in: ['reported', 'under_review', 'dispatched', 'in_progress'] } } },
        { $group: { _id: '$areaName', count: { $sum: 1 }, urgent: { $sum: { $cond: ['$isUrgent', 1, 0] } } } },
        { $sort: { count: -1 } },
        { $limit: 3 }
      ])
    ]);

    const incidentsByCategory = categoryAggr.map(a => ({ name: a._id, value: a.count }));
    const resolutionTimeTrends = resolutionAggr.map(a => ({ date: a._id, avgTime: Math.round(a.avgTimeHours || 0), resolved: a.count }));
    const hotspotAreas = hotspotAggr.map(a => ({ area: a._id, count: a.count, urgent: a.urgent }));

    res.json({ 
      stats: { active, underReview, slaBreached, resolvedToday, total },
      incidentsByCategory,
      resolutionTimeTrends,
      hotspotAreas
    });
  } catch (error) { next(error); }
});

export default router;
