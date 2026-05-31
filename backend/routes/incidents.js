import express from 'express';
import Incident from '../models/Incident.js';
import Comment from '../models/Comment.js';
import User from '../models/User.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import { validateIncidentInput, validateCommentInput } from '../middleware/validate.js';
import { upload, handleUploadError } from '../middleware/upload.js';
import { AppError } from '../middleware/error.js';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { calculateIncidentCredibility } from '../services/contradictionLearning.js';
import {
  buildIncidentScopeFilter,
  canViewSensitiveIncident,
  resolveIncidentRouting,
} from '../services/routingService.js';
import { shadowAnalyzeIncident } from '../services/mlService.js';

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

const postLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, max: 5,
  message: { error: { message: 'Too many posts. Maximum 5 per hour.', code: 'POST_RATE_LIMIT' } },
  validate: false,
});

// POST /api/incidents
router.post('/', protect, postLimiter,
  upload.fields([{ name: 'photo', maxCount: 1 }, { name: 'video', maxCount: 1 }]),
  handleUploadError, validateIncidentInput,
  async (req, res, next) => {
    try {
      const { title, description, category, subcategory, severity, lat, lng, areaName, pincode, ward, isUrgent, isAnonymous, showPosterName } = req.body;

      let urgentFlag = isUrgent === 'true' || isUrgent === true;
      if (urgentFlag) {
        const urgencyCheck = req.user.canUseUrgency();
        if (!urgencyCheck.allowed) {
          urgentFlag = false;
        }
      }

      const routing = resolveIncidentRouting({
        category, severity, pincode, areaName, ward,
      }, req.tenant);

      const data = {
        tenantId: req.tenantId,
        title, description: description || '', category, subcategory: subcategory || null, severity,
        effectiveSeverity: routing.effectiveSeverity,
        isUrgent: urgentFlag,
        location: { type: 'Point', coordinates: [parseFloat(lng), parseFloat(lat)] },
        areaName, pincode: pincode || null, ward: ward || null,
        department: routing.department,
        targetDepartments: routing.targetDepartments,
        visibilityDepartments: routing.visibilityDepartments,
        boundaryCodes: routing.boundaryCodes,
        routing: routing.routing,
        sla: routing.sla,
        poster: req.user._id,
        isAnonymous: isAnonymous === 'true' || isAnonymous === true,
        showPosterName: showPosterName === 'true' || showPosterName === true,
        isLocationManual: req.body.isLocationManual === 'true',
        isSensitive: ['child_safety', 'women_safety', 'corruption'].includes(category),
      };

      if (data.isAnonymous && data.showPosterName) data.showPosterName = false;
      if (data.isAnonymous) {
        // Generate a persistent cryptographic pseudonym for this user in this area
        const hash = crypto.createHash('sha256')
          .update(req.user._id.toString() + areaName + (process.env.JWT_SECRET || 'nagarsetu_salt'))
          .digest('hex');
        data.anonymousId = `Anon-${hash.substring(0, 6)}`;
      }

      if (req.files?.photo?.[0]) {
        const p = req.files.photo[0];
        if (p.size > 5 * 1024 * 1024) return next(new AppError('Photo must be under 5MB', 400));
        data.photo = { url: `/uploads/${p.filename}`, thumbnail: `/uploads/${p.filename}` };
      }
      if (req.files?.video?.[0]) {
        const v = req.files.video[0];
        if (v.size > 20 * 1024 * 1024) return next(new AppError('Video must be under 20MB', 400));
        data.video = { url: `/uploads/${v.filename}`, thumbnail: null };
      }

      const incident = new Incident(data);
      await incident.save();
      shadowAnalyzeIncident(incident);

      req.user.postCount += 1;
      if (urgentFlag) {
        req.user.useUrgency();
      }
      req.user.karma.lastActivity = new Date();
      req.user.lastActiveAt = new Date();
      await req.user.save();

      // Check for contradictions within 200m
      try {
        const contradiction = await Incident.checkContradiction(incident);
        if (contradiction) {
          const groupId = uuidv4();
          incident.hasContradiction = true;
          incident.contradictingIncident = contradiction._id;
          incident.contradictionGroup = groupId;
          incident.contradictionConfidence = contradiction.$locals?.contradictionConfidence || 0;
          incident.contradictionDetectedBy = 'adaptive_model';
          contradiction.hasContradiction = true;
          contradiction.contradictingIncident = incident._id;
          contradiction.contradictionGroup = groupId;
          contradiction.contradictionConfidence = contradiction.$locals?.contradictionConfidence || 0;
          contradiction.contradictionDetectedBy = 'adaptive_model';

          // Calculate credibility
          const posterUser = await User.findById(incident.poster);
          const otherUser = await User.findById(contradiction.poster);
          incident.credibilityScore = calculateIncidentCredibility(incident, posterUser);
          contradiction.credibilityScore = calculateIncidentCredibility(contradiction, otherUser);
          incident.isPrimary = incident.credibilityScore >= contradiction.credibilityScore;
          contradiction.isPrimary = !incident.isPrimary;
          await incident.save();
          await contradiction.save();
        } else {
          // If no contradiction, check for duplicates (Hotspot Heuristics)
          const duplicate = await Incident.checkDuplicate(incident);
          if (duplicate) {
            incident.isDuplicate = true;
            incident.duplicateOf = duplicate._id;
            await incident.save();
          }
        }
      } catch (err) {
        console.log('[Heuristics] Check failed (non-critical):', err.message);
      }

      const io = req.app.get('io');
      if (io) {
        io.emit('new-incident', { id: incident._id, title: incident.title, category: incident.category, severity: incident.effectiveSeverity, areaName: incident.areaName, isUrgent: incident.isUrgent, location: incident.location });
        io.to(`tenant:${req.tenantId}`).emit('new-incident', { id: incident._id, category: incident.category, department: incident.department });
        for (const code of incident.boundaryCodes || []) io.to(`boundary:${code}`).emit('new-incident', { id: incident._id });
      }

      res.status(201).json({ incident });
    } catch (error) { next(error); }
  }
);

// GET /api/incidents — Feed
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, category, severity, status, lat, lng, radius = 5000, sort = 'score', search } = req.query;
    const filter = buildIncidentScopeFilter(req.user, req, { activeOnly: false });
    if (category) filter.category = category;
    if (severity) filter.severity = severity;
    if (status) filter.status = status; else filter.status = { $nin: ['closed', 'verified'] };
    if (search) filter.$text = { $search: search };
    // Default geographic filtering based on query params
    if (lat && lng) {
      // NGO/Authority max radius limitation
      let searchRadius = parseInt(radius);
      if (req.user && ['ngo', 'authority'].includes(req.user.role)) {
        searchRadius = Math.min(searchRadius, 30000); // Max 30km
      }
      filter.location = { $geoWithin: { $centerSphere: [ [parseFloat(lng), parseFloat(lat)], searchRadius / 6378100 ] } };
    }

    const p = Math.max(1, parseInt(page));
    const l = Math.min(50, Math.max(1, parseInt(limit)));
    const sortObj = sort === 'recent' ? { createdAt: -1 } : { feedScore: -1, createdAt: -1 };

    const [incidents, total] = await Promise.all([
      Incident.find(filter).sort(sortObj).skip((p - 1) * l).limit(l).populate('poster', 'name karma.tier').lean(),
      Incident.countDocuments(filter),
    ]);

    const sanitized = incidents.map((inc) => {
      const r = { ...inc };
      if (inc.isSensitive && !canViewSensitiveIncident(req.user, inc)) {
        if (r.photo) r.photo = { restricted: true };
        if (r.video) r.video = { restricted: true };
        if (r.resolutionProof) r.resolutionProof = { restricted: true };
      }
      if (inc.isAnonymous) { r.poster = null; r.postedBy = `Reported from ${inc.areaName}`; }
      else if (inc.showPosterName && inc.poster) { r.postedBy = `Reported by ${inc.poster.name || 'Citizen'}, ${inc.areaName}`; }
      else { r.poster = null; r.postedBy = `Reported from ${inc.areaName}`; }
      return r;
    });

    res.json({ incidents: sanitized, pagination: { page: p, limit: l, total, pages: Math.ceil(total / l) } });
  } catch (error) { next(error); }
});

// GET /api/incidents/map
router.get('/map', optionalAuth, async (req, res, next) => {
  try {
    const { lat, lng, radius = 5000, category, status } = req.query;
    const filter = buildIncidentScopeFilter(req.user, req, { activeOnly: false });
    if (category) filter.category = category;
    if (status) filter.status = status; else filter.status = { $nin: ['closed', 'verified'] };
    // Default geographic filtering based on query params
    if (lat && lng) {
      // NGO/Authority max radius limitation
      let searchRadius = parseInt(radius);
      if (req.user && ['ngo', 'authority'].includes(req.user.role)) {
        searchRadius = Math.min(searchRadius, 30000); // Max 30km
      }
      filter.location = { $geoWithin: { $centerSphere: [ [parseFloat(lng), parseFloat(lat)], searchRadius / 6378100 ] } };
    }

    const pins = await Incident.find(filter).select('title category effectiveSeverity severity status location areaName confirmCount disputeCount isUrgent createdAt').limit(500).lean();
    res.json({ pins });
  } catch (error) { next(error); }
});

// GET /api/incidents/:id
router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const incident = await Incident.findOne(tenantScopedIdFilter(req, req.params.id)).populate('poster', 'name karma.tier karma.points').populate('resolvedBy', 'name role');
    if (!incident) throw new AppError('Incident not found', 404);

    const result = incident.toObject();
    if (result.isSensitive && !canViewSensitiveIncident(req.user, result)) {
      if (result.photo) result.photo = { restricted: true };
      if (result.video) result.video = { restricted: true };
      if (result.resolutionProof) result.resolutionProof = { restricted: true };
    }
    if (incident.isAnonymous) { result.poster = null; result.postedBy = `Reported from ${incident.areaName}`; }
    else if (incident.showPosterName && incident.poster) { result.postedBy = `Reported by ${incident.poster.name || 'Citizen'}, ${incident.areaName}`; }
    else { result.poster = null; result.postedBy = `Reported from ${incident.areaName}`; }

    if (req.user) {
      const Vote = (await import('../models/Vote.js')).default;
      const uv = await Vote.findOne({ incident: incident._id, user: req.user._id });
      result.userVote = uv ? uv.type : null;
      result.isFollowing = incident.followers?.includes(req.user._id);
    }
    res.json({ incident: result });
  } catch (error) { next(error); }
});

// POST /api/incidents/:id/follow
router.post('/:id/follow', protect, async (req, res, next) => {
  try {
    const incident = await Incident.findOne(tenantScopedIdFilter(req, req.params.id));
    if (!incident) throw new AppError('Incident not found', 404);
    const userId = req.user._id;
    const isF = incident.followers.includes(userId);
    if (isF) { incident.followers = incident.followers.filter((f) => !f.equals(userId)); incident.followerCount = Math.max(0, incident.followerCount - 1); }
    else { incident.followers.push(userId); incident.followerCount += 1; }
    await incident.save();
    res.json({ isFollowing: !isF, followerCount: incident.followerCount });
  } catch (error) { next(error); }
});

// POST /api/incidents/:id/flag
router.post('/:id/flag', protect, async (req, res, next) => {
  try {
    const { reason } = req.body;
    if (!reason || !['fake', 'hate_speech', 'privacy_violation', 'spam'].includes(reason)) throw new AppError('Valid flag reason required', 400);
    const incident = await Incident.findOne(tenantScopedIdFilter(req, req.params.id));
    if (!incident) throw new AppError('Incident not found', 404);
    if (incident.flags.some((f) => f.flaggedBy.equals(req.user._id))) throw new AppError('Already flagged', 400);
    incident.flags.push({ flaggedBy: req.user._id, reason });
    incident.flagCount += 1;
    const recent = incident.flags.filter((f) => Date.now() - new Date(f.createdAt).getTime() < 3600000);
    if (recent.length >= 5) incident.isHidden = true;
    await incident.save();
    res.json({ message: 'Flagged', flagCount: incident.flagCount });
  } catch (error) { next(error); }
});

// GET /api/incidents/:id/comments
router.get('/:id/comments', optionalAuth, async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const p = Math.max(1, parseInt(page)); const l = Math.min(50, Math.max(1, parseInt(limit)));
    const incident = await Incident.findOne(tenantScopedIdFilter(req, req.params.id)).select('_id');
    if (!incident) throw new AppError('Incident not found', 404);
    const comments = await Comment.find({ incident: incident._id }).sort({ createdAt: -1 }).skip((p - 1) * l).limit(l).populate('user', 'name karma.tier role');
    const total = await Comment.countDocuments({ incident: incident._id });
    res.json({ comments, pagination: { page: p, limit: l, total, pages: Math.ceil(total / l) } });
  } catch (error) { next(error); }
});

// POST /api/incidents/:id/comments
router.post('/:id/comments', protect, validateCommentInput, async (req, res, next) => {
  try {
    const incident = await Incident.findOne(tenantScopedIdFilter(req, req.params.id));
    if (!incident) throw new AppError('Incident not found', 404);
    const comment = new Comment({ incident: incident._id, user: req.user._id, text: req.body.text, isOfficial: ['ngo', 'authority'].includes(req.user.role), officialRole: ['ngo', 'authority'].includes(req.user.role) ? req.user.role : null });
    await comment.save();
    incident.commentCount += 1;
    await incident.save();
    const populated = await comment.populate('user', 'name karma.tier role');
    const io = req.app.get('io');
    if (io) io.to(`incident:${incident._id}`).emit('new-comment', { incidentId: incident._id, comment: populated });
    res.status(201).json({ comment: populated });
  } catch (error) { next(error); }
});

export default router;
