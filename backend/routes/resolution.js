import express from 'express';
import Incident from '../models/Incident.js';
import Vote from '../models/Vote.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';
import { upload, handleUploadError } from '../middleware/upload.js';
import { settleKarma } from '../services/karmaService.js';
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

// POST /api/incidents/:id/resolve — mark incident resolved
router.post('/:id/resolve', protect, upload.single('proof'), handleUploadError, async (req, res, next) => {
  try {
    const { note } = req.body;
    let proofUrl = '';
    if (req.file) {
      if (req.file.size > 5 * 1024 * 1024) throw new AppError('Proof photo must be under 5MB', 400);
      proofUrl = `/uploads/${req.file.filename}`;
    } else {
      throw new AppError('Resolution proof photo is required', 400);
    }
    
    const incident = await Incident.findOne(tenantScopedIdFilter(req, req.params.id));
    if (!incident) throw new AppError('Incident not found', 404);
    if (['resolved', 'verified', 'closed'].includes(incident.status)) {
      throw new AppError('Incident already resolved', 400);
    }

    // Only poster, authority, or NGO can resolve
    const isOwner = incident.poster.equals(req.user._id);
    const isPrivileged = ['authority', 'ngo', 'admin'].includes(req.user.role) && canOperateOnIncident(req.user, incident);
    if (!isOwner && !isPrivileged) throw new AppError('Not authorized to resolve', 403);

    incident.status = 'resolved';
    incident.resolvedAt = new Date();
    incident.resolvedBy = req.user._id;
    incident.resolutionProof = { note: note || '', url: proofUrl || '' };
    
    if (incident.createdAt) {
      incident.resolutionTimeHours = Math.round(
        (Date.now() - incident.createdAt.getTime()) / (1000 * 60 * 60)
      );
    }
    incident.resolutionSide = 'confirmed'; // resolved = confirmed side wins

    // Run karma settlement (which also saves the incident)
    await settleKarma(incident);

    const io = req.app.get('io');
    if (io) io.to(`incident:${incident._id}`).emit('status-update', {
      incidentId: incident._id, status: 'resolved',
    });

    res.json({ status: 'resolved', resolutionTimeHours: incident.resolutionTimeHours });
  } catch (error) { next(error); }
});

// POST /api/incidents/:id/verify — citizen confirms resolution is real
router.post('/:id/verify', protect, async (req, res, next) => {
  try {
    const incident = await Incident.findOne(tenantScopedIdFilter(req, req.params.id));
    if (!incident) throw new AppError('Incident not found', 404);
    if (incident.status !== 'resolved') throw new AppError('Incident is not resolved yet', 400);
    if (!incident.poster.equals(req.user._id) && req.user.role !== 'admin') {
      throw new AppError('Only the original reporter can verify the resolution', 403);
    }

    incident.status = 'verified';
    await incident.save();

    // Bonus karma for resolver
    if (incident.resolvedBy) {
      const resolver = await User.findById(incident.resolvedBy);
      if (resolver) {
        resolver.addKarma(5, 'resolution_verified', incident._id);
        await resolver.save();
      }
    }

    const io = req.app.get('io');
    if (io) io.to(`incident:${incident._id}`).emit('status-update', {
      incidentId: incident._id, status: 'verified',
    });

    res.json({ status: 'verified' });
  } catch (error) { next(error); }
});

export default router;
