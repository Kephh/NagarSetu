import express from 'express';
import ContactRequest from '../models/ContactRequest.js';
import Incident from '../models/Incident.js';
import { protect, authorize } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';
import { canOperateOnIncident } from '../services/routingService.js';

const router = express.Router();

function tenantScopedIdFilter(req, id) {
  return {
    _id: id,
    $or: [
      { tenantId: req.tenantId },
      { tenantId: { $exists: false } },
      { tenantId: null },
    ],
  };
}

// POST /api/contact/:incidentId/request — Request contact with poster
router.post('/:incidentId/request', protect, authorize('ngo', 'authority', 'admin'), async (req, res, next) => {
  try {
    const { reason } = req.body;
    const incident = await Incident.findOne(tenantScopedIdFilter(req, req.params.incidentId));
    if (!incident) throw new AppError('Incident not found', 404);
    if (!canOperateOnIncident(req.user, incident)) {
      throw new AppError('This incident is outside your department or jurisdiction', 403, 'JURISDICTION_FORBIDDEN');
    }

    // Check for existing pending request
    const existing = await ContactRequest.findOne({
      incident: incident._id,
      requester: req.user._id,
      status: 'pending',
    });
    if (existing) throw new AppError('Contact request already pending', 400);

    const request = await ContactRequest.create({
      incident: incident._id,
      requester: req.user._id,
      poster: incident.poster,
      tenantId: incident.tenantId,
      requesterRole: req.user.role,
      reason: reason || '',
    });

    // Emit notification to poster via socket
    const io = req.app.get('io');
    if (io) {
      io.to(`user:${incident.poster}`).emit('contact-request', {
        requestId: request._id,
        incidentId: incident._id,
        incidentTitle: incident.title,
        requesterName: req.user.organization?.name || req.user.name,
        requesterRole: req.user.role,
      });
    }

    res.status(201).json({ requestId: request._id, status: 'pending' });
  } catch (error) { next(error); }
});

// POST /api/contact/:requestId/respond — Allow or decline contact
router.post('/:requestId/respond', protect, async (req, res, next) => {
  try {
    const { action } = req.body; // 'approve' or 'decline'
    if (!['approve', 'decline'].includes(action)) {
      throw new AppError('Action must be "approve" or "decline"', 400);
    }

    const request = await ContactRequest.findOne({
      _id: req.params.requestId,
      $or: [{ tenantId: req.tenantId }, { tenantId: { $exists: false } }, { tenantId: null }],
    });
    if (!request) throw new AppError('Contact request not found', 404);
    if (!request.poster.equals(req.user._id)) {
      throw new AppError('Only the poster can respond', 403);
    }
    if (request.status !== 'pending') {
      throw new AppError('Request already responded to', 400);
    }

    request.status = action === 'approve' ? 'approved' : 'declined';
    request.respondedAt = new Date();
    await request.save();

    // Notify requester
    const io = req.app.get('io');
    if (io) {
      io.to(`user:${request.requester}`).emit('contact-response', {
        requestId: request._id,
        status: request.status,
      });
    }

    res.json({ status: request.status });
  } catch (error) { next(error); }
});

// GET /api/contact/my-requests — Get pending contact requests for current user
router.get('/my-requests', protect, async (req, res, next) => {
  try {
    const requests = await ContactRequest.find({
      $or: [{ tenantId: req.tenantId }, { tenantId: { $exists: false } }, { tenantId: null }],
      poster: req.user._id,
      status: 'pending',
    })
      .populate('requester', 'name role organization.name')
      .populate('incident', 'title category areaName')
      .sort({ createdAt: -1 })
      .limit(20);

    res.json({ requests });
  } catch (error) { next(error); }
});

export default router;
