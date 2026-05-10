import express from 'express';
import Incident from '../models/Incident.js';
import StatusUpdate from '../models/StatusUpdate.js';
import User from '../models/User.js';
import { protect, authorize } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';
import { upload, handleUploadError } from '../middleware/upload.js';
import { settleKarma } from '../services/karmaService.js';

const router = express.Router();

// ─── Department routing map ───
const CATEGORY_DEPARTMENT = {
  infrastructure: 'roads',
  disaster: 'general',
  corruption: 'anti_corruption', // HARDCODED — never routed to local ward
  environment: 'environment',
  health_food: 'health',
  child_safety: 'child_welfare',
  women_safety: 'police',
  crime_safety: 'police',
  consumer_fraud: 'general',
  medical_emergency: 'health',
  fire_hazard: 'fire',
  other: 'general',
};

// ─── SLA defaults (milliseconds) ───
const SLA_ACKNOWLEDGE = {
  critical: 2 * 60 * 60 * 1000,
  high: 24 * 60 * 60 * 1000,
  medium: 72 * 60 * 60 * 1000,
  low: 7 * 24 * 60 * 60 * 1000,
};
const SLA_RESOLVE = {
  critical: 24 * 60 * 60 * 1000,
  high: 72 * 60 * 60 * 1000,
  medium: 7 * 24 * 60 * 60 * 1000,
  low: 30 * 24 * 60 * 60 * 1000,
};

// Force critical SLAs for emergency categories
function getEffectiveSeverity(incident) {
  const emergencyCategories = ['medical_emergency', 'fire_hazard', 'child_safety', 'women_safety'];
  if (emergencyCategories.includes(incident.category)) {
    return incident.severity === 'critical' ? 'critical' : 'high';
  }
  return incident.effectiveSeverity || incident.severity;
}

async function logStatusChange(incident, fromStatus, toStatus, user, extra = {}) {
  await StatusUpdate.create({
    incident: incident._id,
    fromStatus,
    toStatus,
    changedBy: user._id,
    role: user.role,
    ...extra,
  });
}

// ────────────────────────────────────────────
// POST /api/workflow/:id/review — Take under review
// ────────────────────────────────────────────
router.post('/:id/review', protect, authorize('ngo', 'authority', 'admin'), async (req, res, next) => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident not found', 404);
    if (incident.status !== 'reported') throw new AppError('Can only review reported incidents', 400);

    // Anti-corruption firewall
    if (incident.category === 'corruption' && req.user.organization?.department !== 'anti_corruption') {
      throw new AppError('Corruption cases can only be reviewed by Anti-Corruption department', 403);
    }

    const prev = incident.status;
    incident.status = 'under_review';

    const sev = getEffectiveSeverity(incident);
    incident.sla = {
      acknowledgeDue: new Date(Date.now() + SLA_ACKNOWLEDGE[sev]),
      resolveDue: new Date(Date.now() + SLA_RESOLVE[sev]),
      breached: false,
      breachCount: 0,
    };

    if (req.user.role === 'ngo') {
      incident.assignedTo = { ...incident.assignedTo?.toObject?.() || {}, ngo: req.user._id };
    } else {
      incident.assignedTo = {
        ...incident.assignedTo?.toObject?.() || {},
        authority: req.user._id,
        department: req.user.organization?.department || CATEGORY_DEPARTMENT[incident.category],
      };
    }

    await incident.save();
    await logStatusChange(incident, prev, 'under_review', req.user, {
      note: `Taken under review by ${req.user.organization?.name || req.user.name}`,
      slaDeadline: incident.sla.acknowledgeDue,
    });

    req.user.addKarma(5, 'reviewed_incident', incident._id);
    await req.user.save();

    const io = req.app.get('io');
    if (io) io.to(`incident:${incident._id}`).emit('status-update', {
      incidentId: incident._id, status: 'under_review',
      reviewer: req.user.organization?.name || req.user.name,
    });

    res.json({ status: 'under_review', sla: incident.sla });
  } catch (error) { next(error); }
});

// ────────────────────────────────────────────
// POST /api/workflow/:id/dispatch — Dispatch volunteer
// ────────────────────────────────────────────
router.post('/:id/dispatch', protect, authorize('ngo', 'admin'), async (req, res, next) => {
  try {
    const { volunteerName } = req.body;
    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident not found', 404);
    if (incident.status !== 'under_review') throw new AppError('Must be under review to dispatch', 400);

    const prev = incident.status;
    incident.status = 'dispatched';
    incident.assignedTo = {
      ...incident.assignedTo?.toObject?.() || {},
      officer: { name: volunteerName || 'Field volunteer' },
    };

    await incident.save();
    await logStatusChange(incident, prev, 'dispatched', req.user, {
      note: `Volunteer dispatched to site`,
      assignedTo: { name: volunteerName || 'Field volunteer', internal: true },
    });

    req.user.addKarma(3, 'dispatched_volunteer', incident._id);
    await req.user.save();

    const io = req.app.get('io');
    if (io) io.to(`incident:${incident._id}`).emit('status-update', {
      incidentId: incident._id, status: 'dispatched',
    });

    res.json({ status: 'dispatched' });
  } catch (error) { next(error); }
});

// ────────────────────────────────────────────
// POST /api/workflow/:id/field-report — Add field report
// ────────────────────────────────────────────
router.post('/:id/field-report', protect, authorize('ngo', 'authority', 'admin'), async (req, res, next) => {
  try {
    const { note, photoUrl } = req.body;
    if (!note?.trim()) throw new AppError('Field report note is required', 400);

    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident not found', 404);

    const update = await StatusUpdate.create({
      incident: incident._id,
      fromStatus: incident.status,
      toStatus: incident.status, // Status doesn't change for field reports
      changedBy: req.user._id,
      role: req.user.role,
      note: note.trim(),
      photo: photoUrl ? { url: photoUrl } : undefined,
      isFieldReport: true,
    });

    const io = req.app.get('io');
    if (io) io.to(`incident:${incident._id}`).emit('field-report', {
      incidentId: incident._id,
      note: note.trim(),
      by: req.user.organization?.name || req.user.name,
    });

    res.json({ update });
  } catch (error) { next(error); }
});

// ────────────────────────────────────────────
// POST /api/workflow/:id/escalate — Escalate to local body
// ────────────────────────────────────────────
router.post('/:id/escalate', protect, authorize('ngo', 'admin'), async (req, res, next) => {
  try {
    const { department, note } = req.body;
    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident not found', 404);
    if (!['under_review', 'dispatched'].includes(incident.status)) {
      throw new AppError('Must be under review or dispatched to escalate', 400);
    }

    // Anti-corruption firewall: corruption MUST go to anti_corruption
    let targetDept = department || CATEGORY_DEPARTMENT[incident.category];
    if (incident.category === 'corruption') {
      targetDept = 'anti_corruption';
    }

    const prev = incident.status;
    incident.status = 'escalated';
    incident.escalatedFrom = req.user._id;
    incident.escalationNote = note || '';
    incident.assignedTo = {
      ...incident.assignedTo?.toObject?.() || {},
      department: targetDept,
    };

    await incident.save();
    await logStatusChange(incident, prev, 'escalated', req.user, {
      note: `Escalated to ${targetDept}: ${note || 'No note'}`,
      department: targetDept,
    });

    req.user.addKarma(10, 'escalated_correctly', incident._id);
    await req.user.save();

    const io = req.app.get('io');
    if (io) io.to(`incident:${incident._id}`).emit('status-update', {
      incidentId: incident._id, status: 'escalated', department: targetDept,
    });

    res.json({ status: 'escalated', department: targetDept });
  } catch (error) { next(error); }
});

// ────────────────────────────────────────────
// POST /api/workflow/:id/accept — Authority accepts escalation
// ────────────────────────────────────────────
router.post('/:id/accept', protect, authorize('authority', 'admin'), async (req, res, next) => {
  try {
    const { officerName } = req.body;
    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident not found', 404);
    if (incident.status !== 'escalated') throw new AppError('Can only accept escalated incidents', 400);

    const prev = incident.status;
    incident.status = 'in_progress';
    incident.assignedTo = {
      ...incident.assignedTo?.toObject?.() || {},
      authority: req.user._id,
      officer: { name: officerName || 'Assigned officer' },
    };

    await incident.save();
    await logStatusChange(incident, prev, 'in_progress', req.user, {
      note: `Accepted by ${req.user.organization?.name || 'Authority'}`,
      assignedTo: { name: officerName || 'Assigned officer', internal: true },
    });

    req.user.addKarma(5, 'acknowledged_within_sla', incident._id);
    await req.user.save();

    const io = req.app.get('io');
    if (io) io.to(`incident:${incident._id}`).emit('status-update', {
      incidentId: incident._id, status: 'in_progress',
    });

    res.json({ status: 'in_progress' });
  } catch (error) { next(error); }
});

// ────────────────────────────────────────────
// POST /api/workflow/:id/reassign — Reassign to different department (once)
// ────────────────────────────────────────────
router.post('/:id/reassign', protect, authorize('authority', 'admin'), async (req, res, next) => {
  try {
    const { department, reason } = req.body;
    if (!department || !reason?.trim()) throw new AppError('Department and reason required', 400);

    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident not found', 404);
    if (incident.reassignedOnce) throw new AppError('Can only reassign once', 400);

    // Cannot reassign corruption away from anti_corruption
    if (incident.category === 'corruption' && department !== 'anti_corruption') {
      throw new AppError('Corruption cases cannot be reassigned away from Anti-Corruption', 403);
    }

    incident.assignedTo = {
      ...incident.assignedTo?.toObject?.() || {},
      department,
      authority: null,
      officer: { name: '' },
    };
    incident.reassignedOnce = true;
    incident.status = 'escalated'; // Back to escalated for new department

    await incident.save();
    await logStatusChange(incident, 'in_progress', 'escalated', req.user, {
      note: `Reassigned to ${department}: ${reason}`,
      department,
    });

    const io = req.app.get('io');
    if (io) io.to(`incident:${incident._id}`).emit('status-update', {
      incidentId: incident._id, status: 'escalated', department,
    });

    res.json({ status: 'escalated', department });
  } catch (error) { next(error); }
});

// ────────────────────────────────────────────
// POST /api/workflow/:id/resolve — NGO/Authority resolves
// ────────────────────────────────────────────
router.post('/:id/resolve', protect, authorize('ngo', 'authority', 'admin'), upload.single('proof'), handleUploadError, async (req, res, next) => {
  try {
    const { note } = req.body;
    let proofUrl = '';
    if (req.file) {
      if (req.file.size > 5 * 1024 * 1024) throw new AppError('Proof photo must be under 5MB', 400);
      proofUrl = `/uploads/${req.file.filename}`;
    } else {
      throw new AppError('Resolution proof photo is required', 400);
    }
    
    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident not found', 404);
    if (['resolved', 'verified', 'closed'].includes(incident.status)) {
      throw new AppError('Incident already resolved or closed', 400);
    }

    const prev = incident.status;
    incident.status = 'resolved';
    incident.resolvedAt = new Date();
    incident.resolvedBy = req.user._id;
    incident.resolutionProof = { note: note || '', url: proofUrl || '' };
    incident.resolutionTimeHours = Math.round(
      (Date.now() - incident.createdAt.getTime()) / (1000 * 60 * 60)
    );
    incident.resolutionSide = 'confirmed';

    // Settles karma for voters/poster and saves the incident
    await settleKarma(incident);
    await logStatusChange(incident, prev, 'resolved', req.user, {
      note: note || 'Marked as resolved',
      photo: proofUrl ? { url: proofUrl } : undefined,
    });

    // Karma based on who resolved
    const isNgo = req.user.role === 'ngo';
    const wasEscalated = incident.escalatedFrom != null;
    if (isNgo && !wasEscalated) {
      req.user.addKarma(30, 'resolved_directly', incident._id);
    } else if (isNgo && wasEscalated) {
      req.user.addKarma(20, 'resolved_after_escalation', incident._id);
    } else {
      req.user.addKarma(20, 'authority_resolved', incident._id);
    }
    await req.user.save();

    // Give assist credit to NGO that escalated
    if (wasEscalated && req.user.role === 'authority') {
      const escalator = await User.findById(incident.escalatedFrom);
      if (escalator) {
        escalator.addKarma(10, 'escalation_led_to_resolution', incident._id);
        await escalator.save();
      }
    }

    const io = req.app.get('io');
    if (io) io.to(`incident:${incident._id}`).emit('status-update', {
      incidentId: incident._id, status: 'resolved',
    });

    res.json({ status: 'resolved', resolutionTimeHours: incident.resolutionTimeHours });
  } catch (error) { next(error); }
});

// ────────────────────────────────────────────
// POST /api/workflow/:id/close — Close without action
// ────────────────────────────────────────────
router.post('/:id/close', protect, authorize('ngo', 'authority', 'admin'), async (req, res, next) => {
  try {
    const { reason } = req.body;
    if (!reason?.trim()) throw new AppError('Reason for closing is required', 400);

    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident not found', 404);

    const prev = incident.status;
    incident.status = 'closed';
    incident.closedReason = reason.trim();

    await incident.save();
    await logStatusChange(incident, prev, 'closed', req.user, {
      note: `Closed: ${reason.trim()}`,
    });

    const io = req.app.get('io');
    if (io) io.to(`incident:${incident._id}`).emit('status-update', {
      incidentId: incident._id, status: 'closed',
    });

    res.json({ status: 'closed', reason: reason.trim() });
  } catch (error) { next(error); }
});

// ────────────────────────────────────────────
// POST /api/workflow/:id/mark-not-urgent — Demote urgency
// ────────────────────────────────────────────
router.post('/:id/mark-not-urgent', protect, authorize('ngo', 'authority', 'admin'), async (req, res, next) => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident not found', 404);
    if (!incident.isUrgent) throw new AppError('Incident is not marked urgent', 400);

    incident.isUrgent = false;
    incident.feedScore = incident.calculateFeedScore();
    await incident.save();

    // Penalize poster
    const poster = await User.findById(incident.poster);
    if (poster) {
      poster.penalizeUrgencyMisuse();
      await poster.save();
    }

    await logStatusChange(incident, incident.status, incident.status, req.user, {
      note: 'Urgency removed — not actually urgent',
    });

    res.json({ isUrgent: false });
  } catch (error) { next(error); }
});

// ────────────────────────────────────────────
// GET /api/workflow/queue — Get incidents for NGO/authority
// ────────────────────────────────────────────
router.get('/queue', protect, authorize('ngo', 'authority', 'admin'), async (req, res, next) => {
  try {
    const { status, severity, category, page = 1, limit = 20, view = 'active' } = req.query;
    const filter = { isHidden: false, isArchived: false };

    if (view === 'history') {
      filter.status = { $in: ['closed', 'verified'] };
      // History for specific user: they were either assigned or resolved it
      filter.$or = [
        { 'assignedTo.ngo': req.user._id },
        { 'assignedTo.authority': req.user._id },
        { resolvedBy: req.user._id }
      ];
    } else {
      // Filter by status
      if (status) filter.status = status;
      else filter.status = { $nin: ['closed', 'verified'] };
    }

    if (severity) filter.severity = severity;
    if (category) filter.category = category;

    // Anti-corruption firewall: non-anti-corruption users never see corruption
    if (req.user.organization?.department !== 'anti_corruption') {
      filter.category = filter.category || { $ne: 'corruption' };
      if (typeof filter.category === 'string' && filter.category === 'corruption') {
        throw new AppError('Corruption cases are handled by Anti-Corruption department only', 403);
      }
    }

    // Authority sees only their department's categories
    if (req.user.role === 'authority' && req.user.organization?.department) {
      const dept = req.user.organization.department;
      if (!category) {
        const deptCategories = Object.entries(CATEGORY_DEPARTMENT)
          .filter(([, d]) => d === dept)
          .map(([cat]) => cat);
        if (deptCategories.length > 0) {
          filter.category = { $in: deptCategories };
        }
      }
    }

    // --- NGO/Authority 30km limitation & fallback ---
    if (view !== 'history' && ['ngo', 'authority'].includes(req.user.role)) {
      const userCoords = req.user.location?.coordinates?.coordinates;
      if (userCoords && userCoords.length === 2) {
        filter.location = {
          $near: {
            $geometry: { type: 'Point', coordinates: userCoords },
            $maxDistance: 30000 // 30km radius limit
          }
        };
      } else if (req.user.role === 'ngo' && req.user.organization?.operatingArea?.pincodes?.length) {
        filter.pincode = { $in: req.user.organization.operatingArea.pincodes };
      } else if (req.user.location?.homePincode) {
        filter.pincode = req.user.location.homePincode;
      }
    }

    const p = Math.max(1, parseInt(page));
    const l = Math.min(50, Math.max(1, parseInt(limit)));

    const [incidents, total] = await Promise.all([
      Incident.find(filter)
        .sort({ feedScore: -1, createdAt: -1 })
        .skip((p - 1) * l)
        .limit(l)
        .populate('poster', 'name')
        .populate('assignedTo.ngo', 'name organization.name')
        .populate('assignedTo.authority', 'name organization.name')
        .lean(),
      Incident.countDocuments(filter),
    ]);

    res.json({
      incidents,
      pagination: { page: p, limit: l, total, pages: Math.ceil(total / l) },
    });
  } catch (error) { next(error); }
});

// ────────────────────────────────────────────
// GET /api/workflow/:id/timeline — Get status update timeline
// ────────────────────────────────────────────
router.get('/:id/timeline', async (req, res, next) => {
  try {
    const updates = await StatusUpdate.find({ incident: req.params.id })
      .sort({ createdAt: 1 })
      .populate('changedBy', 'name role organization.name')
      .lean();

    // Filter out internal assignments for public view
    const publicUpdates = updates.map(u => {
      const pub = { ...u };
      if (pub.assignedTo?.internal) {
        pub.assignedTo = { name: 'Assigned', internal: true };
      }
      return pub;
    });

    res.json({ timeline: publicUpdates });
  } catch (error) { next(error); }
});

export default router;
