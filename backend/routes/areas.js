import express from 'express';
import Incident from '../models/Incident.js';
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

// GET /api/areas/search?q=FC+Road
router.get('/search', async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.length < 2) throw new AppError('Search query too short', 400);

    const incidents = await Incident.find({
      $text: { $search: q },
      ...tenantScope(req),
      isHidden: false, isArchived: false,
      status: { $nin: ['closed', 'verified'] },
    }).sort({ feedScore: -1 }).limit(30)
      .select('title category severity effectiveSeverity areaName pincode confirmCount disputeCount status location createdAt isUrgent');

    // Group by area
    const areaMap = {};
    incidents.forEach((inc) => {
      const key = inc.areaName || inc.pincode || 'Unknown';
      if (!areaMap[key]) areaMap[key] = { areaName: key, incidents: [], count: 0 };
      areaMap[key].incidents.push(inc);
      areaMap[key].count += 1;
    });

    res.json({ results: incidents, areas: Object.values(areaMap) });
  } catch (error) { next(error); }
});

// GET /api/areas/:areaName — Public area page (no auth)
router.get('/:areaName', async (req, res, next) => {
  try {
    const areaName = decodeURIComponent(req.params.areaName);
    const filter = { ...tenantScope(req), areaName: { $regex: areaName, $options: 'i' }, isHidden: false, isArchived: false };

    const [active, resolved, all] = await Promise.all([
      Incident.find({ ...filter, status: { $nin: ['resolved', 'verified', 'closed'] } })
        .sort({ feedScore: -1 }).limit(50)
        .select('title category severity effectiveSeverity areaName confirmCount disputeCount status location createdAt isUrgent'),
      Incident.find({ ...filter, status: { $in: ['resolved', 'verified'] } })
        .sort({ resolvedAt: -1 }).limit(10)
        .select('title category severity areaName status resolvedAt resolutionTimeHours createdAt'),
      Incident.countDocuments(filter),
    ]);

    // Category breakdown
    const breakdown = {};
    active.forEach((inc) => {
      breakdown[inc.category] = (breakdown[inc.category] || 0) + 1;
    });

    // Average resolution time
    const resolvedWithTime = resolved.filter((r) => r.resolutionTimeHours);
    const avgResTime = resolvedWithTime.length > 0
      ? resolvedWithTime.reduce((s, r) => s + r.resolutionTimeHours, 0) / resolvedWithTime.length
      : null;

    // Longest unresolved
    const longest = active.length > 0
      ? active.reduce((oldest, inc) => (inc.createdAt < oldest.createdAt ? inc : oldest))
      : null;

    res.json({
      areaName,
      totalActive: active.length,
      totalAll: all,
      categoryBreakdown: breakdown,
      avgResolutionTimeHours: avgResTime,
      longestUnresolved: longest ? { title: longest.title, daysPending: Math.floor((Date.now() - longest.createdAt) / 86400000) } : null,
      activeIncidents: active,
      recentResolutions: resolved,
    });
  } catch (error) { next(error); }
});

export default router;
