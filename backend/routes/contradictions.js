import express from 'express';
import Incident from '../models/Incident.js';
import Vote from '../models/Vote.js';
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

function calculateProximityVote(incident, lat, lng, isHereNow, userWeight) {
  let distanceKm = null;
  let proximityMultiplier = 1;
  let verifiedPresence = false;

  if (lat && lng) {
    const [incidentLng, incidentLat] = incident.location.coordinates;
    const voterLat = parseFloat(lat);
    const voterLng = parseFloat(lng);
    if (!Number.isFinite(voterLat) || !Number.isFinite(voterLng)) {
      return {
        distanceKm,
        proximityMultiplier,
        verifiedPresence,
        weight: userWeight,
      };
    }
    const earthRadiusKm = 6371;
    const dLat = (voterLat - incidentLat) * Math.PI / 180;
    const dLng = (voterLng - incidentLng) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2
      + Math.cos(incidentLat * Math.PI / 180) * Math.cos(voterLat * Math.PI / 180)
      * Math.sin(dLng / 2) ** 2;
    distanceKm = earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    if (isHereNow && distanceKm <= 0.5) {
      proximityMultiplier = 4;
      verifiedPresence = true;
    } else if (distanceKm <= 1) {
      proximityMultiplier = 3;
    } else if (distanceKm <= 5) {
      proximityMultiplier = 2;
    }
  }

  return {
    distanceKm,
    proximityMultiplier,
    verifiedPresence,
    weight: userWeight * proximityMultiplier,
  };
}

function removeVoteFromIncident(incident, vote) {
  if (!vote) return;

  if (vote.type === 'confirm') {
    incident.confirmCount = Math.max(0, (incident.confirmCount || 0) - 1);
    incident.weightedConfirms = Math.max(0, (incident.weightedConfirms || 0) - (vote.weight || 0));
  } else {
    incident.disputeCount = Math.max(0, (incident.disputeCount || 0) - 1);
    incident.weightedDisputes = Math.max(0, (incident.weightedDisputes || 0) - (vote.weight || 0));
  }

  if (vote.verifiedPresence) {
    incident.verifiedByPresent = Math.max(0, (incident.verifiedByPresent || 0) - 1);
  }
}

function applyVoteToIncident(incident, type, voteMeta) {
  if (type === 'confirm') {
    incident.confirmCount = (incident.confirmCount || 0) + 1;
    incident.weightedConfirms = (incident.weightedConfirms || 0) + voteMeta.weight;
  } else {
    incident.disputeCount = (incident.disputeCount || 0) + 1;
    incident.weightedDisputes = (incident.weightedDisputes || 0) + voteMeta.weight;
  }

  if (voteMeta.verifiedPresence) {
    incident.verifiedByPresent = (incident.verifiedByPresent || 0) + 1;
  }
}

function updateVoteDocument(vote, type, voteMeta) {
  vote.previousType = vote.type;
  vote.type = type;
  vote.weight = voteMeta.weight;
  vote.distanceKm = voteMeta.distanceKm;
  vote.proximityMultiplier = voteMeta.proximityMultiplier;
  vote.isHereNow = voteMeta.verifiedPresence;
  vote.verifiedPresence = voteMeta.verifiedPresence;
  vote.isPhysicallyPresent = voteMeta.verifiedPresence;
  vote.changedAt = new Date();
}

// GET /api/contradictions/:incidentId - get the contradicting incident.
router.get('/:incidentId', async (req, res, next) => {
  try {
    const incident = await Incident.findOne(tenantScopedIdFilter(req, req.params.incidentId));
    if (!incident) throw new AppError('Incident not found', 404);

    if (!incident.hasContradiction || !incident.contradictingIncident) {
      return res.json({ hasContradiction: false, alternative: null });
    }

    const alternative = await Incident.findOne(tenantScopedIdFilter(req, incident.contradictingIncident))
      .populate('poster', 'name karma.tier');

    res.json({
      hasContradiction: true,
      alternative,
      isPrimary: incident.isPrimary,
      confidence: incident.contradictionConfidence,
    });
  } catch (error) { next(error); }
});

// POST /api/contradictions/:incidentId/vote - vote on which side is accurate.
router.post('/:incidentId/vote', protect, async (req, res, next) => {
  try {
    const { side, lat, lng, isHereNow } = req.body;
    if (!['this', 'other'].includes(side)) {
      throw new AppError('Side must be "this" or "other"', 400);
    }

    const incident = await Incident.findOne(tenantScopedIdFilter(req, req.params.incidentId));
    if (!incident) throw new AppError('Incident not found', 404);
    if (!incident.hasContradiction || !incident.contradictingIncident) {
      throw new AppError('No contradiction on this incident', 400);
    }

    const other = await Incident.findOne(tenantScopedIdFilter(req, incident.contradictingIncident));
    if (!other) throw new AppError('Contradicting incident not found', 404);
    if (incident.poster.equals(req.user._id) || other.poster.equals(req.user._id)) {
      throw new AppError('Cannot vote on your own contradiction', 400);
    }

    const voteType = side === 'this' ? 'confirm' : 'dispute';
    const otherVoteType = side === 'this' ? 'dispute' : 'confirm';
    const voteMeta = calculateProximityVote(
      incident,
      lat,
      lng,
      isHereNow === true || isHereNow === 'true',
      req.user.getVoteWeight()
    );

    const [existingVote, existingOther] = await Promise.all([
      Vote.findOne({ incident: incident._id, user: req.user._id }),
      Vote.findOne({ incident: other._id, user: req.user._id }),
    ]);

    if (existingVote?.checkLock() || existingOther?.checkLock()) {
      throw new AppError('Vote is locked', 400);
    }

    removeVoteFromIncident(incident, existingVote);
    removeVoteFromIncident(other, existingOther);

    if (existingVote) {
      updateVoteDocument(existingVote, voteType, voteMeta);
      await existingVote.save();
    } else {
      await Vote.create({
        incident: incident._id,
        user: req.user._id,
        type: voteType,
        weight: voteMeta.weight,
        distanceKm: voteMeta.distanceKm,
        proximityMultiplier: voteMeta.proximityMultiplier,
        isHereNow: voteMeta.verifiedPresence,
        verifiedPresence: voteMeta.verifiedPresence,
        isPhysicallyPresent: voteMeta.verifiedPresence,
      });
    }

    if (existingOther) {
      updateVoteDocument(existingOther, otherVoteType, voteMeta);
      await existingOther.save();
    } else {
      await Vote.create({
        incident: other._id,
        user: req.user._id,
        type: otherVoteType,
        weight: voteMeta.weight,
        distanceKm: voteMeta.distanceKm,
        proximityMultiplier: voteMeta.proximityMultiplier,
        isHereNow: voteMeta.verifiedPresence,
        verifiedPresence: voteMeta.verifiedPresence,
        isPhysicallyPresent: voteMeta.verifiedPresence,
      });
    }

    applyVoteToIncident(incident, voteType, voteMeta);
    applyVoteToIncident(other, otherVoteType, voteMeta);

    const [posterUser, otherPosterUser] = await Promise.all([
      User.findById(incident.poster),
      User.findById(other.poster),
    ]);
    incident.credibilityScore = calculateIncidentCredibility(incident, posterUser);
    other.credibilityScore = calculateIncidentCredibility(other, otherPosterUser);
    incident.isPrimary = incident.credibilityScore >= other.credibilityScore;
    other.isPrimary = other.credibilityScore > incident.credibilityScore;
    incident.feedScore = incident.calculateFeedScore();
    other.feedScore = other.calculateFeedScore();

    await Promise.all([
      incident.save(),
      other.save(),
      queueContradictionTrainingSignal(incident, other, {
        side,
        userId: req.user._id,
        sampleWeight: voteMeta.verifiedPresence ? Math.max(2, voteMeta.weight) : voteMeta.weight,
      }),
    ]);

    const totalVotes = incident.confirmCount + incident.disputeCount;
    const io = req.app.get('io');
    if (totalVotes >= 20 && io) {
      io.to(`incident:${incident._id}`).emit('contradiction-resolved', { incidentId: incident._id });
    }

    if (io) {
      io.to(`incident:${incident._id}`).emit('vote-update', {
        incidentId: incident._id,
        confirmCount: incident.confirmCount,
        disputeCount: incident.disputeCount,
        verifiedByPresent: incident.verifiedByPresent,
      });
      io.to(`incident:${other._id}`).emit('vote-update', {
        incidentId: other._id,
        confirmCount: other.confirmCount,
        disputeCount: other.disputeCount,
        verifiedByPresent: other.verifiedByPresent,
      });
    }

    res.json({
      voted: side,
      confirmCount: incident.confirmCount,
      disputeCount: incident.disputeCount,
      verifiedPresence: voteMeta.verifiedPresence,
      verifiedByPresent: incident.verifiedByPresent,
      other: {
        incidentId: other._id,
        confirmCount: other.confirmCount,
        disputeCount: other.disputeCount,
      },
    });
  } catch (error) { next(error); }
});

export default router;
