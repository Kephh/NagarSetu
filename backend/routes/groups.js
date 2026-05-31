import express from 'express';
import Group from '../models/Group.js';
import User from '../models/User.js';
import TagAssignment from '../models/TagAssignment.js';
import { protect, authorize } from '../middleware/auth.js';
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

function normalizeList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value).split(',').map((item) => item.trim()).filter(Boolean);
}

// ─── HELPER: Check if user is admin of a group via TagAssignment ───
async function isGroupAdmin(userId, groupId) {
  const tag = await TagAssignment.findOne({
    userId, groupId, role: 'admin', status: 'active',
  });
  return tag && tag.isCurrentlyValid();
}

// ─── MY GROUPS ───
router.get('/my-groups', protect, async (req, res, next) => {
  try {
    // Find all active tags for this user
    const tags = await TagAssignment.find({
      userId: req.user._id, status: 'active', ...tenantScope(req),
    }).lean();

    const groupIds = tags.map(t => t.groupId);
    const groups = await Group.aggregate([
      { $match: { _id: { $in: groupIds }, ...tenantScope(req) } },
      {
        $lookup: {
          from: 'tagassignments',
          let: { gid: '$_id' },
          pipeline: [
            { $match: { $expr: { $and: [{ $eq: ['$groupId', '$$gid'] }, { $eq: ['$status', 'active'] }] } } },
            { $count: 'count' },
          ],
          as: 'tagCount',
        },
      },
      { $addFields: { memberCount: { $ifNull: [{ $arrayElemAt: ['$tagCount.count', 0] }, 0] } } },
      { $project: { tagCount: 0 } }
    ]);

    // Attach the user's role and tag info to each group
    const enriched = groups.map(g => {
      const tag = tags.find(t => t.groupId.toString() === g._id.toString());
      return { ...g, myRole: tag?.role, myTagId: tag?._id, myValidTo: tag?.validTo };
    });

    res.json({ groups: enriched });
  } catch (error) { next(error); }
});

// ─── DISCOVER ───
router.get('/discover', protect, async (req, res, next) => {
  try {
    const { q, type, page = 1, limit = 20, sort = 'popular' } = req.query;
    const p = Math.max(1, parseInt(page));
    const l = Math.min(50, Math.max(1, parseInt(limit)));

    const filter = { ...tenantScope(req) };
    if (q && q.trim().length >= 2) {
      filter.name = { $regex: q.trim(), $options: 'i' };
    }
    if (type && ['community', 'ngo', 'authority'].includes(type)) {
      filter.type = type;
    }

    let sortObj = sort === 'newest' ? { createdAt: -1 } : sort === 'name' ? { name: 1 } : { memberCount: -1, createdAt: -1 };

    const pipeline = [
      { $match: filter },
      {
        $lookup: {
          from: 'tagassignments',
          let: { gid: '$_id' },
          pipeline: [
            { $match: { $expr: { $and: [{ $eq: ['$groupId', '$$gid'] }, { $eq: ['$status', 'active'] }] } } },
            { $count: 'count' },
          ],
          as: 'tagCount',
        },
      },
      { $addFields: { memberCount: { $ifNull: [{ $arrayElemAt: ['$tagCount.count', 0] }, 0] } } },
      { $sort: sortObj },
      { $skip: (p - 1) * l },
      { $limit: l },
      { $project: { name: 1, type: 1, description: 1, department: 1, isVerified: 1, memberCount: 1, 'operatingArea.pincodes': 1, 'operatingArea.areaNames': 1, createdAt: 1 } },
    ];

    const [groups, total] = await Promise.all([
      Group.aggregate(pipeline),
      Group.countDocuments(filter),
    ]);

    // Check which groups user is already a member of
    const userTags = await TagAssignment.find({
      userId: req.user._id, groupId: { $in: groups.map(g => g._id) }, status: { $in: ['active', 'pending'] },
    }).lean();

    const tagMap = {};
    userTags.forEach(t => { tagMap[t.groupId.toString()] = t.status; });

    const enriched = groups.map(g => ({
      ...g,
      isMember: tagMap[g._id.toString()] === 'active',
      isPending: tagMap[g._id.toString()] === 'pending',
    }));

    res.json({ groups: enriched, pagination: { page: p, limit: l, total, pages: Math.ceil(total / l) } });
  } catch (error) { next(error); }
});

// ─── CREATE GROUP ───
router.post('/', protect, async (req, res, next) => {
  try {
    const { name, type, description, department, pincodes, areaNames, authorityLevel, categoryScopes, departmentScopes, boundaryCodes } = req.body;

    if (!['community', 'ngo', 'authority'].includes(type)) {
      throw new AppError('Invalid group type', 400);
    }

    const groupData = {
      name, tenantId: req.tenantId, type, description,
      createdBy: req.user._id,
      members: [], // Keep empty — using TagAssignment now
      operatingArea: { pincodes: normalizeList(pincodes), areaNames: normalizeList(areaNames) },
    };

    if (type !== 'community') {
      groupData.department = department;
      groupData.authorityLevel = Number(authorityLevel || 0);
      groupData.categoryScopes = normalizeList(categoryScopes);
      groupData.departmentScopes = normalizeList(departmentScopes);
      groupData.boundaryCodes = normalizeList(boundaryCodes);
    }
    if (req.user.role === 'admin') groupData.isVerified = true;

    const group = await Group.create(groupData);

    // Auto-tag creator as admin
    await TagAssignment.create({
      tenantId: req.tenantId,
      userId: req.user._id,
      groupId: group._id,
      role: 'admin',
      taggedBy: req.user._id,
      validFrom: new Date(),
      validTo: null,
      description: 'Group creator',
      status: 'active',
    });

    res.status(201).json({ group });
  } catch (error) { next(error); }
});

// ─── TAG A USER (Admin of group) ───
router.post('/:id/tag', protect, async (req, res, next) => {
  try {
    const group = await Group.findOne({ _id: req.params.id, ...tenantScope(req) });
    if (!group) throw new AppError('Group not found', 404);

    // Gov groups: only system admin can tag
    if (group.type === 'authority' && req.user.role !== 'admin') {
      throw new AppError('Only system administrators can tag users into government groups', 403);
    }

    // Others: must be group admin
    if (group.type !== 'authority') {
      const admin = await isGroupAdmin(req.user._id, group._id);
      if (!admin && req.user.role !== 'admin') {
        throw new AppError('Only group admins can tag users', 403);
      }
    }

    const { userId, role = 'member', validFrom, validTo, description } = req.body;
    if (!userId) throw new AppError('userId is required', 400);

    const targetUser = await User.findById(userId);
    if (!targetUser) throw new AppError('User not found', 404);

    // Check if already tagged
    const existing = await TagAssignment.findOne({
      userId, groupId: group._id, status: 'active',
    });
    if (existing) throw new AppError('User is already an active member of this group', 400);

    const tag = await TagAssignment.create({
      tenantId: req.tenantId,
      userId,
      groupId: group._id,
      role,
      taggedBy: req.user._id,
      validFrom: validFrom ? new Date(validFrom) : new Date(),
      validTo: validTo ? new Date(validTo) : null,
      description: description || '',
      status: 'active',
    });

    res.status(201).json({ tag });
  } catch (error) { next(error); }
});

// ─── REVOKE A TAG ───
router.post('/:id/revoke/:tagId', protect, async (req, res, next) => {
  try {
    const group = await Group.findOne({ _id: req.params.id, ...tenantScope(req) });
    if (!group) throw new AppError('Group not found', 404);

    const admin = await isGroupAdmin(req.user._id, group._id);
    if (!admin && req.user.role !== 'admin') {
      throw new AppError('Only group admins can revoke tags', 403);
    }

    const tag = await TagAssignment.findOne({ _id: req.params.tagId, groupId: group._id });
    if (!tag) throw new AppError('Tag not found', 404);

    // Prevent revoking last admin
    if (tag.role === 'admin') {
      const adminCount = await TagAssignment.countDocuments({
        groupId: group._id, role: 'admin', status: 'active', _id: { $ne: tag._id },
      });
      if (adminCount === 0) throw new AppError('Cannot revoke the last admin of a group', 400);
    }

    tag.status = 'revoked';
    tag.revokedBy = req.user._id;
    tag.revokedAt = new Date();
    tag.revokeReason = req.body.reason || '';
    await tag.save();

    // If the user's activeGroupId is this group, clear it
    await User.findByIdAndUpdate(tag.userId, { $unset: { activeGroupId: 1 } });

    res.json({ message: 'Tag revoked', tag });
  } catch (error) { next(error); }
});

// ─── REQUEST TO JOIN (Community: auto-approved, NGO: pending, Gov: blocked) ───
router.post('/:id/request-join', protect, async (req, res, next) => {
  try {
    const group = await Group.findOne({ _id: req.params.id, ...tenantScope(req) });
    if (!group) throw new AppError('Group not found', 404);

    if (group.type === 'authority') {
      throw new AppError('Government groups do not accept join requests. An admin must tag you directly.', 400);
    }

    // Check existing
    const existing = await TagAssignment.findOne({
      userId: req.user._id, groupId: group._id, status: { $in: ['active', 'pending'] },
    });
    if (existing) {
      throw new AppError(existing.status === 'active' ? 'Already a member' : 'Join request already pending', 400);
    }

    const status = group.type === 'community' ? 'active' : 'pending'; // community: auto-approve

    const tag = await TagAssignment.create({
      tenantId: req.tenantId,
      userId: req.user._id,
      groupId: group._id,
      role: 'member',
      taggedBy: req.user._id,
      validFrom: new Date(),
      validTo: null,
      description: req.body.reason || 'Requested to join',
      status,
    });

    res.json({
      message: status === 'active' ? 'Joined successfully' : 'Join request submitted. Awaiting admin approval.',
      tag,
    });
  } catch (error) { next(error); }
});

// ─── APPROVE JOIN REQUEST ───
router.post('/:id/approve/:tagId', protect, async (req, res, next) => {
  try {
    const group = await Group.findOne({ _id: req.params.id, ...tenantScope(req) });
    if (!group) throw new AppError('Group not found', 404);

    const admin = await isGroupAdmin(req.user._id, group._id);
    if (!admin && req.user.role !== 'admin') {
      throw new AppError('Only group admins can approve requests', 403);
    }

    const tag = await TagAssignment.findOne({ _id: req.params.tagId, groupId: group._id, status: 'pending' });
    if (!tag) throw new AppError('Pending request not found', 404);

    tag.status = 'active';
    tag.taggedBy = req.user._id; // record who approved
    if (req.body.role) tag.role = req.body.role;
    if (req.body.validTo) tag.validTo = new Date(req.body.validTo);
    if (req.body.description) tag.description = req.body.description;
    await tag.save();

    res.json({ message: 'Request approved', tag });
  } catch (error) { next(error); }
});

// ─── REJECT JOIN REQUEST ───
router.post('/:id/reject/:tagId', protect, async (req, res, next) => {
  try {
    const group = await Group.findOne({ _id: req.params.id, ...tenantScope(req) });
    if (!group) throw new AppError('Group not found', 404);

    const admin = await isGroupAdmin(req.user._id, group._id);
    if (!admin && req.user.role !== 'admin') {
      throw new AppError('Only group admins can reject requests', 403);
    }

    const tag = await TagAssignment.findOne({ _id: req.params.tagId, groupId: group._id, status: 'pending' });
    if (!tag) throw new AppError('Pending request not found', 404);

    tag.status = 'revoked';
    tag.revokedBy = req.user._id;
    tag.revokedAt = new Date();
    tag.revokeReason = req.body.reason || 'Rejected';
    await tag.save();

    res.json({ message: 'Request rejected', tag });
  } catch (error) { next(error); }
});

// ─── LIST GROUP MEMBERS (with tag details) ───
router.get('/:id/members', protect, async (req, res, next) => {
  try {
    const group = await Group.findOne({ _id: req.params.id, ...tenantScope(req) });
    if (!group) throw new AppError('Group not found', 404);

    const { status = 'active' } = req.query;
    const filter = { groupId: group._id };
    if (status === 'all') {
      // no status filter
    } else {
      filter.status = status;
    }

    const tags = await TagAssignment.find(filter)
      .populate('userId', 'readableId name phone role karma.tier avatar')
      .populate('taggedBy', 'readableId name')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ members: tags, groupType: group.type, isVerified: group.isVerified });
  } catch (error) { next(error); }
});

// ─── PENDING TAG REQUESTS (for Worklist) ───
router.get('/tag-requests', protect, async (req, res, next) => {
  try {
    // Find groups where user is admin
    const adminTags = await TagAssignment.find({
      userId: req.user._id, role: 'admin', status: 'active', ...tenantScope(req),
    }).lean();

    const adminGroupIds = adminTags.map(t => t.groupId);

    if (adminGroupIds.length === 0) return res.json({ requests: [] });

    const pending = await TagAssignment.find({
      groupId: { $in: adminGroupIds }, status: 'pending',
    })
      .populate('userId', 'readableId name phone role karma.tier')
      .populate('groupId', 'name type')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ requests: pending });
  } catch (error) { next(error); }
});

// ─── UPDATE MEMBER ROLE ───
router.patch('/:id/members/:tagId', protect, async (req, res, next) => {
  try {
    const { role } = req.body;
    const group = await Group.findOne({ _id: req.params.id, ...tenantScope(req) });
    if (!group) throw new AppError('Group not found', 404);

    const admin = await isGroupAdmin(req.user._id, group._id);
    if (!admin && req.user.role !== 'admin') {
      throw new AppError('Only group admins can manage roles', 403);
    }

    const tag = await TagAssignment.findOne({ _id: req.params.tagId, groupId: group._id, status: 'active' });
    if (!tag) throw new AppError('Active tag not found', 404);

    // Prevent demoting last admin
    if (tag.role === 'admin' && role !== 'admin') {
      const adminCount = await TagAssignment.countDocuments({
        groupId: group._id, role: 'admin', status: 'active', _id: { $ne: tag._id },
      });
      if (adminCount === 0) throw new AppError('Cannot demote the last admin', 400);
    }

    tag.role = role;
    await tag.save();

    res.json({ message: `Role updated to ${role}`, tag });
  } catch (error) { next(error); }
});

// ─── CONTEXT SWITCH ───
router.post('/switch', protect, async (req, res, next) => {
  try {
    const { groupId } = req.body;

    if (groupId) {
      const group = await Group.findOne({ _id: groupId, ...tenantScope(req) });
      if (!group) throw new AppError('Group not found', 404);

      // Check active tag
      const tag = await TagAssignment.findOne({
        userId: req.user._id, groupId, status: 'active',
      });
      if (!tag) throw new AppError('You do not have an active tag in this group', 403);
      if (!tag.isCurrentlyValid()) {
        tag.status = 'expired';
        await tag.save();
        throw new AppError('Your access to this group has expired', 403);
      }

      if (!group.isVerified) {
        throw new AppError('This group is not yet verified', 403);
      }
      if (group.type === 'community') {
        throw new AppError('Community groups do not have official context switching', 400);
      }

      req.user.activeGroupId = groupId;
    } else {
      req.user.activeGroupId = null;
    }

    await req.user.save();
    res.json({ message: 'Context switched', activeGroupId: req.user.activeGroupId });
  } catch (error) { next(error); }
});

// ─── ADMIN: GET UNVERIFIED GROUPS ───
router.get('/unverified', protect, authorize('admin'), async (req, res, next) => {
  try {
    const groups = await Group.find({
      isVerified: false,
      type: { $in: ['ngo', 'authority'] },
      ...tenantScope(req)
    }).sort({ createdAt: -1 }).lean();

    // Fetch the admin of each unverified group to display who requested it
    const enriched = await Promise.all(groups.map(async g => {
      const tag = await TagAssignment.findOne({ groupId: g._id, role: 'admin' })
        .populate('userId', 'name readableId phone karma.tier');
      return { ...g, requester: tag ? tag.userId : null };
    }));

    res.json({ groups: enriched });
  } catch (error) { next(error); }
});

// ─── ADMIN: VERIFY GROUP ───
router.post('/:id/verify', protect, authorize('admin'), async (req, res, next) => {
  try {
    const group = await Group.findOne({ _id: req.params.id, ...tenantScope(req) });
    if (!group) throw new AppError('Group not found', 404);
    
    group.isVerified = true;
    await group.save();
    
    res.json({ message: 'Group successfully verified', group });
  } catch (error) { next(error); }
});

// ─── ADMIN: REJECT/DELETE UNVERIFIED GROUP ───
router.post('/:id/reject-group', protect, authorize('admin'), async (req, res, next) => {
  try {
    const group = await Group.findOne({ _id: req.params.id, isVerified: false, ...tenantScope(req) });
    if (!group) throw new AppError('Unverified group not found', 404);

    // Delete associated tag assignments first
    await TagAssignment.deleteMany({ groupId: group._id });
    await Group.deleteOne({ _id: group._id });

    res.json({ message: 'Group request rejected and deleted' });
  } catch (error) { next(error); }
});

export default router;
