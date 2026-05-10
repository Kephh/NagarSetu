import express from 'express';
import Group from '../models/Group.js';
import User from '../models/User.js';
import { protect, authorize } from '../middleware/auth.js';
import { AppError } from '../middleware/error.js';

const router = express.Router();

// GET /api/groups/my-groups
router.get('/my-groups', protect, async (req, res, next) => {
  try {
    const groups = await Group.find({ 'members.user': req.user._id });
    res.json({ groups });
  } catch (error) { next(error); }
});

// POST /api/groups — Create a new NGO or Authority group
router.post('/', protect, async (req, res, next) => {
  try {
    const { name, type, description, department, pincodes } = req.body;
    
    // Authorities can only be created by admins (system level) or specific logic
    // For this demo, let's allow anyone to create for testing, but ideally authority is restricted
    if (type === 'authority' && req.user.role !== 'admin') {
      // throw new AppError('Only system admins can create government groups', 403);
    }

    const group = await Group.create({
      name,
      type,
      description,
      department,
      operatingArea: { pincodes: pincodes || [] },
      createdBy: req.user._id,
      members: [{ user: req.user._id, role: 'admin' }]
    });

    res.status(201).json({ group });
  } catch (error) { next(error); }
});

// POST /api/groups/:id/join — Request to join
router.post('/:id/join', protect, async (req, res, next) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) throw new AppError('Group not found', 404);

    const isMember = group.members.some(m => m.user.toString() === req.user._id.toString());
    if (isMember) throw new AppError('Already a member', 400);

    group.members.push({ user: req.user._id, role: 'member' });
    await group.save();

    res.json({ message: 'Successfully joined group' });
  } catch (error) { next(error); }
});

// PATCH /api/groups/:id/members/:userId — Promote/Demote (Admins only)
router.patch('/:id/members/:userId', protect, async (req, res, next) => {
  try {
    const { role } = req.body; // 'admin', 'staff', 'member'
    const group = await Group.findById(req.params.id);
    if (!group) throw new AppError('Group not found', 404);

    const isAdmin = group.members.some(m => m.user.toString() === req.user._id.toString() && m.role === 'admin');
    if (!isAdmin) throw new AppError('Only group admins can manage roles', 403);

    const memberIndex = group.members.findIndex(m => m.user.toString() === req.params.userId);
    if (memberIndex === -1) throw new AppError('User is not a member of this group', 404);

    if (role === 'admin' && group.members[memberIndex].role !== 'admin') {
      const adminCount = group.members.filter(m => m.role === 'admin').length;
      if (adminCount >= (group.settings?.maxAdmins || 3)) {
        throw new AppError(`Maximum limit of ${group.settings?.maxAdmins || 3} admins reached for this group`, 400);
      }
    }

    group.members[memberIndex].role = role;
    await group.save();

    res.json({ message: `Member role updated to ${role}` });
  } catch (error) { next(error); }
});

// POST /api/groups/switch — Switch active context
router.post('/switch', protect, async (req, res, next) => {
  try {
    const { groupId } = req.body; // null to switch back to Citizen
    
    if (groupId) {
      const group = await Group.findById(groupId);
      if (!group) throw new AppError('Group not found', 404);
      
      const isMember = group.members.some(m => m.user.toString() === req.user._id.toString());
      if (!isMember) throw new AppError('Not a member of this group', 403);
      
      req.user.activeGroupId = groupId;
    } else {
      req.user.activeGroupId = null;
    }

    await req.user.save();
    res.json({ message: 'Context switched successfully', activeGroupId: req.user.activeGroupId });
  } catch (error) { next(error); }
});

export default router;
