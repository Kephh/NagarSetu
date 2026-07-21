import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Group from '../models/Group.js';
import { AppError } from './error.js';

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
    const userId = typeof decoded.id === 'string' ? decoded.id : String(decoded.id);

    // Check if user still exists
    const user = await User.findById(userId).select('+karma');
    if (!user) {
      throw new AppError('User no longer exists', 401, 'USER_NOT_FOUND');
    }

    // Check if user is banned
    if (user.isBanned) {
      throw new AppError('Your account has been suspended', 403, 'ACCOUNT_BANNED');
    }

    // Update last active without re-validating the partially selected document
    user.lastActiveAt = new Date();
    await User.updateOne({ _id: user._id }, { $set: { lastActiveAt: user.lastActiveAt } });

    req.user = user;

    // --- Dynamic Role/Context Override ---
    if (user.activeGroupId) {
      const group = await Group.findById(user.activeGroupId);
      if (group) {
        const member = group.members.find(m => m.user.toString() === user._id.toString());
        if (member && (member.role === 'admin' || member.role === 'staff')) {
          // Grant NGO/Authority powers based on group type
          req.user.role = group.type; 
          req.user.organization = {
            name: group.name,
            department: group.department,
            operatingArea: group.operatingArea
          };
        }
      }
    }

    next();
  } catch (error) {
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
      const userId = typeof decoded.id === 'string' ? decoded.id : String(decoded.id);
      const user = await User.findById(userId);
      if (user && !user.isBanned) {
        req.user = user;
        
        // Optional context override
        if (user.activeGroupId) {
          const group = await Group.findById(user.activeGroupId);
          if (group) {
            const member = group.members.find(m => m.user.toString() === user._id.toString());
            if (member && (member.role === 'admin' || member.role === 'staff')) {
              req.user.role = group.type;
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
