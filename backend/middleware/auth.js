import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Group from '../models/Group.js';
import TagAssignment from '../models/TagAssignment.js';
import { AppError } from './error.js';
import { DEFAULT_TENANT_ID } from '../config/governance.js';

// Protect routes — requires valid JWT
export const protect = async (req, res, next) => {
  try {
    let token;

    // Get token from Authorization header
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      throw new AppError('Authentication required', 401, 'NO_TOKEN');
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Check if user still exists
    const user = await User.findById(decoded.id).select('+karma');
    if (!user) {
      throw new AppError('User no longer exists', 401, 'USER_NOT_FOUND');
    }

    // Check if user is banned
    if (user.isBanned) {
      throw new AppError('Your account has been suspended', 403, 'ACCOUNT_BANNED');
    }

    const requestTenantId = req.tenantId || decoded.tenantId || DEFAULT_TENANT_ID;
    if (!user.tenantId) {
      user.tenantId = requestTenantId;
    }
    if (user.tenantId !== requestTenantId && user.role !== 'admin') {
      throw new AppError('This account does not belong to the requested tenant', 403, 'TENANT_FORBIDDEN');
    }

    // Update last active
    user.lastActiveAt = new Date();
    await user.save({ validateBeforeSave: false });

    req.user = user;

    // --- Dynamic Role/Context Override ---
    if (user.activeGroupId) {
      const group = await Group.findOne({
        _id: user.activeGroupId,
        $or: [{ tenantId: requestTenantId }, { tenantId: { $exists: false } }, { tenantId: null }],
      });
      if (group) {
        const tag = await TagAssignment.findOne({
          userId: user._id,
          groupId: group._id,
          status: 'active'
        });

        // Only verified ngo/authority groups grant powers — community groups never do
        if (tag && tag.isCurrentlyValid() && (tag.role === 'admin' || tag.role === 'staff') && group.isVerified && group.type !== 'community') {
          // Grant NGO/Authority powers based on group type
          req.user.role = group.type; 
          req.user.organization = {
            name: group.name,
            department: group.department,
            operatingArea: group.operatingArea,
            authorityLevel: group.authorityLevel,
            categoryScopes: group.categoryScopes,
            departmentScopes: group.departmentScopes,
          };
          req.user.authorityLevel = group.authorityLevel || req.user.authorityLevel;
          req.user.categoryScopes = group.categoryScopes || req.user.categoryScopes;
          req.user.departmentScopes = group.departmentScopes || req.user.departmentScopes;
          req.user.boundaryCodes = group.boundaryCodes || req.user.boundaryCodes;
        } else if (tag && !tag.isCurrentlyValid()) {
          // Auto-expire
          tag.status = 'expired';
          await tag.save();
          user.activeGroupId = null;
          await user.save({ validateBeforeSave: false });
        }
      }
    }

    next();
  } catch (error) {
    if (error.name !== 'JsonWebTokenError' && error.name !== 'TokenExpiredError') {
      console.error('[Auth Middleware] Internal Error:', error);
    }
    if (error.isOperational) {
      return next(error);
    }
    next(new AppError('Invalid authentication token', 401, 'INVALID_TOKEN'));
  }
};

// Optional auth — attaches user if token present, but doesn't block
export const optionalAuth = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (user && !user.isBanned) {
        const requestTenantId = req.tenantId || decoded.tenantId || DEFAULT_TENANT_ID;
        if ((!user.tenantId || user.tenantId === requestTenantId || user.role === 'admin')) {
          req.user = user;
        }
        
        // Optional context override
        if (req.user && user.activeGroupId) {
          const group = await Group.findOne({
            _id: user.activeGroupId,
            $or: [{ tenantId: requestTenantId }, { tenantId: { $exists: false } }, { tenantId: null }],
          });
          if (group) {
            const tag = await TagAssignment.findOne({
              userId: user._id,
              groupId: group._id,
              status: 'active'
            });

            // Only verified ngo/authority groups grant powers
            if (tag && tag.isCurrentlyValid() && (tag.role === 'admin' || tag.role === 'staff') && group.isVerified && group.type !== 'community') {
              req.user.role = group.type;
              req.user.organization = {
                ...(req.user.organization?.toObject?.() || req.user.organization || {}),
                name: group.name,
                department: group.department,
                operatingArea: group.operatingArea,
                authorityLevel: group.authorityLevel,
                categoryScopes: group.categoryScopes,
                departmentScopes: group.departmentScopes,
              };
              req.user.authorityLevel = group.authorityLevel || req.user.authorityLevel;
              req.user.categoryScopes = group.categoryScopes || req.user.categoryScopes;
              req.user.departmentScopes = group.departmentScopes || req.user.departmentScopes;
              req.user.boundaryCodes = group.boundaryCodes || req.user.boundaryCodes;
            }
          }
        }
      }
    }
  } catch (e) {
    // Silently ignore invalid tokens for optional auth
  }
  next();
};

// Role-based access control
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new AppError('Insufficient permissions for this action', 403, 'FORBIDDEN'));
    }
    next();
  };
};
