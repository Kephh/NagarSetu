import express from 'express';
import Vote from '../models/Vote.js';
import Incident from '../models/Incident.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';
import { calculateIncidentCredibility, queueContradictionTrainingSignal } from '../services/contradictionLearning.js';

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

// POST /api/votes
router.post('/', protect, async (req, res, next) => {
  try {
    const { incidentId, type, lat, lng, isHereNow } = req.body;
    if (!incidentId || !['confirm', 'dispute'].includes(type)) throw new AppError('Invalid vote data', 400);
    const hereNowRequested = isHereNow === true || isHereNow === 'true';

    const incident = await Incident.findOne(tenantScopedIdFilter(req, incidentId));
    if (!incident) throw new AppError('Incident not found', 404);
    if (incident.poster.equals(req.user._id)) throw new AppError('Cannot vote on your own incident', 400);

    // Calculate proximity
    let distanceKm = null, proximityMult = 1;
    let verifiedPresence = false;
    if (lat && lng) {
      const [iLng, iLat] = incident.location.coordinates;
      const R = 6371;
      const voterLat = parseFloat(lat);
      const voterLng = parseFloat(lng);
      const dLat = (voterLat - iLat) * Math.PI / 180;
      const dLng = (voterLng - iLng) * Math.PI / 180;
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(iLat * Math.PI / 180) * Math.cos(voterLat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
      distanceKm = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

      // "I am here now" verification — must be within 500m
      if (!Number.isFinite(distanceKm)) {
        distanceKm = null;
      } else if (hereNowRequested && distanceKm <= 0.5) {
        proximityMult = 4;
        verifiedPresence = true;
      } else if (distanceKm <= 1) {
        proximityMult = 3;
      } else if (distanceKm <= 5) {
        proximityMult = 2;
      }
    }

    const baseWeight = req.user.getVoteWeight();
    const finalWeight = baseWeight * proximityMult;

    const existing = await Vote.findOne({ incident: incidentId, user: req.user._id });
    if (existing) {
      if (existing.checkLock()) throw new AppError('Vote is locked after 30 minutes', 400);
      const oldType = existing.type;
      const oldWeight = existing.weight;
      const wasVerifiedPresence = existing.verifiedPresence;
      existing.previousType = oldType;
      existing.type = type;
      existing.weight = finalWeight;
      existing.changedAt = new Date();
      existing.isHereNow = hereNowRequested;
      existing.verifiedPresence = verifiedPresence;
      existing.isPhysicallyPresent = verifiedPresence;
      await existing.save();

      // Update incident counts
      if (oldType === 'confirm') { incident.confirmCount -= 1; incident.weightedConfirms -= oldWeight; }
      else { incident.disputeCount -= 1; incident.weightedDisputes -= oldWeight; }
      if (type === 'confirm') { incident.confirmCount += 1; incident.weightedConfirms += finalWeight; }
      else { incident.disputeCount += 1; incident.weightedDisputes += finalWeight; }

      // Update presence count
      if (verifiedPresence && !wasVerifiedPresence) {
        incident.verifiedByPresent = (incident.verifiedByPresent || 0) + 1;
      } else if (!verifiedPresence && wasVerifiedPresence) {
        incident.verifiedByPresent = Math.max(0, (incident.verifiedByPresent || 0) - 1);
      }
    } else {
      await Vote.create({
        incident: incidentId, user: req.user._id, type, weight: finalWeight,
        distanceKm, proximityMultiplier: proximityMult,
        isHereNow: hereNowRequested, verifiedPresence,
        isPhysicallyPresent: verifiedPresence,
      });
      if (type === 'confirm') { incident.confirmCount += 1; incident.weightedConfirms += finalWeight; }
      else { incident.disputeCount += 1; incident.weightedDisputes += finalWeight; }

      if (verifiedPresence) {
        incident.verifiedByPresent = (incident.verifiedByPresent || 0) + 1;
      }
    }

    incident.feedScore = incident.calculateFeedScore();
    await incident.save();

    // Ordinary confirm/dispute clicks on a contradictory post are also user
    // feedback, so use them to refresh the adaptive contradiction scorer.
    if (incident.hasContradiction && incident.contradictingIncident) {
      const other = await Incident.findById(incident.contradictingIncident);
      if (other) {
        const [posterUser, otherPosterUser] = await Promise.all([
          User.findById(incident.poster),
          User.findById(other.poster),
        ]);

        incident.credibilityScore = calculateIncidentCredibility(incident, posterUser);
        other.credibilityScore = calculateIncidentCredibility(other, otherPosterUser);
        incident.isPrimary = incident.credibilityScore >= other.credibilityScore;
        other.isPrimary = other.credibilityScore > incident.credibilityScore;

        await Promise.all([
          incident.save(),
          other.save(),
          other.poster.equals(req.user._id)
            ? Promise.resolve()
            : queueContradictionTrainingSignal(incident, other, {
                side: type === 'confirm' ? 'this' : 'other',
                userId: req.user._id,
                sampleWeight: verifiedPresence ? Math.max(2, finalWeight) : finalWeight,
              }),
        ]);
      }
    }

    // Karma for poster when milestones hit
    if (type === 'confirm' && [5, 10].includes(incident.confirmCount)) {
      const poster = await User.findById(incident.poster);
      if (poster) {
        poster.addKarma(incident.confirmCount === 5 ? 5 : 8, `post_${incident.confirmCount}_confirms`, incident._id);
        await poster.save();
      }
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`incident:${incidentId}`).emit('vote-update', {
        incidentId,
        confirmCount: incident.confirmCount,
        disputeCount: incident.disputeCount,
        verifiedByPresent: incident.verifiedByPresent,
      });
      if (verifiedPresence) {
        io.to(`incident:${incidentId}`).emit('presence-verified', {
          incidentId,
          count: incident.verifiedByPresent,
        });
      }
    }

    res.json({
      type, weight: finalWeight, verifiedPresence,
      confirmCount: incident.confirmCount,
      disputeCount: incident.disputeCount,
      verifiedByPresent: incident.verifiedByPresent,
    });
  } catch (error) { next(error); }
});

export default router;
