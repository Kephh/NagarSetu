import express from 'express';
import AccessRequest from '../models/AccessRequest.js';
import User from '../models/User.js';
import Group from '../models/Group.js';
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

router.use(protect, authorize('admin'));

router.get('/access-requests', async (req, res, next) => {
  try {
    const { status = 'pending' } = req.query;
    const filter = { ...tenantScope(req) };
    if (status !== 'all') filter.status = status;

    const requests = await AccessRequest.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ requests });
  } catch (error) {
    next(error);
  }
});

router.post('/access-requests/:id/approve', async (req, res, next) => {
  try {
    const request = await AccessRequest.findOne({ _id: req.params.id, ...tenantScope(req) });
    if (!request) throw new AppError('Access request not found', 404);
    if (request.status !== 'pending') throw new AppError('Access request was already reviewed', 400);

    const department = req.body.department || request.department || (request.type === 'authority' ? 'general' : null);
    const authorityLevel = Number(req.body.authorityLevel ?? request.authorityLevel ?? (request.type === 'authority' ? 1 : 0));
    const categoryScopes = normalizeList(req.body.categoryScopes).length
      ? normalizeList(req.body.categoryScopes)
      : request.categoryScopes;
    const departmentScopes = normalizeList(req.body.departmentScopes).length
      ? normalizeList(req.body.departmentScopes)
      : request.departmentScopes;
    const pincodes = normalizeList(req.body.pincodes).length
      ? normalizeList(req.body.pincodes)
      : request.operatingArea?.pincodes || [];
    const areaNames = normalizeList(req.body.areaNames).length
      ? normalizeList(req.body.areaNames)
      : request.operatingArea?.areaNames || [];
    const boundaryCodes = normalizeList(req.body.boundaryCodes).length
      ? normalizeList(req.body.boundaryCodes)
      : [...pincodes.map((pincode) => `pincode:${pincode}`), ...areaNames.map((area) => `area:${area.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`)];

    const user = await User.findOneAndUpdate(
      { phone: request.phone },
      {
        tenantId: req.tenantId,
        phone: request.phone,
        name: request.contactName,
        role: request.type,
        authorityLevel,
        isVerified: true,
        categoryScopes,
        departmentScopes,
        boundaryCodes,
        organization: {
          name: request.orgName,
          department,
          authorityLevel,
          categoryScopes,
          departmentScopes,
          operatingArea: { pincodes, areaNames },
        },
        jurisdiction: {
          authorityLevel,
          department,
          departmentScopes,
          categoryScopes,
          pincodes,
          areaNames,
          boundaryCodes,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    let group = null;
    if (req.body.createGroup !== false) {
      group = await Group.findOneAndUpdate(
        { tenantId: req.tenantId, name: request.orgName },
        {
          tenantId: req.tenantId,
          name: request.orgName,
          type: request.type,
          description: request.description || '',
          department,
          authorityLevel,
          categoryScopes,
          departmentScopes,
          boundaryCodes,
          operatingArea: { pincodes, areaNames },
          createdBy: req.user._id,
          members: [{ user: user._id, role: 'admin' }],
          isVerified: true,
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }

    request.status = 'approved';
    request.adminNote = req.body.adminNote || '';
    await request.save();

    res.json({ message: 'Access approved', user, group });
  } catch (error) {
    next(error);
  }
});

router.post('/access-requests/:id/reject', async (req, res, next) => {
  try {
    const request = await AccessRequest.findOne({ _id: req.params.id, ...tenantScope(req) });
    if (!request) throw new AppError('Access request not found', 404);
    if (request.status !== 'pending') throw new AppError('Access request was already reviewed', 400);

    request.status = 'rejected';
    request.adminNote = req.body.adminNote || '';
    await request.save();

    res.json({ message: 'Access rejected' });
  } catch (error) {
    next(error);
  }
});

router.patch('/users/:id/scope', async (req, res, next) => {
  try {
    const user = await User.findOne({ _id: req.params.id, ...tenantScope(req) });
    if (!user) throw new AppError('User not found', 404);

    const categoryScopes = normalizeList(req.body.categoryScopes);
    const departmentScopes = normalizeList(req.body.departmentScopes);
    const boundaryCodes = normalizeList(req.body.boundaryCodes);

    if (req.body.role) user.role = req.body.role;
    if (req.body.authorityLevel !== undefined) user.authorityLevel = Number(req.body.authorityLevel);
    if (categoryScopes.length) user.categoryScopes = categoryScopes;
    if (departmentScopes.length) user.departmentScopes = departmentScopes;
    if (boundaryCodes.length) user.boundaryCodes = boundaryCodes;
    if (req.body.department) {
      user.organization = user.organization || {};
      user.organization.department = req.body.department;
      user.jurisdiction = user.jurisdiction || {};
      user.jurisdiction.department = req.body.department;
    }

    await user.save();
    res.json({ user });
  } catch (error) {
    next(error);
  }
});

export default router;
