import express from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import AccessRequest from '../models/AccessRequest.js';
import Group from '../models/Group.js';
import TagAssignment from '../models/TagAssignment.js';
import { AppError } from '../middleware/error.js';
import { protect } from '../middleware/auth.js';
import { validatePhone } from '../middleware/validate.js';

const router = express.Router();

// Generate OTP
function generateOTP() {
  return crypto.randomInt(100000, 999999).toString();
}

function normalizeList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value).split(',').map((item) => item.trim()).filter(Boolean);
}

// Generate JWT access token
function tokenPayload(user) {
  return {
    id: user._id,
    tenantId: user.tenantId,
    role: user.role,
  };
}

function generateAccessToken(user) {
  return jwt.sign(tokenPayload(user), process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  });
}

// Generate refresh token
function generateRefreshToken(user) {
  return jwt.sign({ ...tokenPayload(user), type: 'refresh' }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  });
}

// ─── POST /api/auth/send-otp ──────────────────────────────────────────────────
router.post('/send-otp', validatePhone, async (req, res, next) => {
  try {
    const { phone } = req.body;
    
    // Find or create user
    let user = await User.findOne({
      phone,
      $or: [{ tenantId: req.tenantId }, { tenantId: { $exists: false } }, { tenantId: null }],
    }).select('+otp.code +otp.expiresAt +otp.attempts +otp.lastSent');
    
    if (!user) {
      user = new User({ phone, tenantId: req.tenantId });
    }

    // Rate limit OTP sends: max 1 per 60 seconds (bypass in non-production environments)
    if (process.env.NODE_ENV === 'production' && user.otp && user.otp.lastSent) {
      const timeSince = Date.now() - new Date(user.otp.lastSent).getTime();
      if (timeSince < 60000) {
        const waitSeconds = Math.ceil((60000 - timeSince) / 1000);
        throw new AppError(`Please wait ${waitSeconds} seconds before requesting another OTP`, 429);
      }
    }

    // Generate OTP
    const otp = generateOTP();
    const expiryMinutes = parseInt(process.env.OTP_EXPIRY_MINUTES) || 5;

    user.otp = {
      code: otp,
      expiresAt: new Date(Date.now() + expiryMinutes * 60 * 1000),
      attempts: 0,
      lastSent: new Date(),
    };

    await user.save();

    // In development, return OTP. In production, send via SMS gateway
    const response = {
      message: 'OTP sent successfully',
      expiresIn: expiryMinutes * 60,
    };

    if (process.env.NODE_ENV !== 'production') {
      response.otp = otp; // ONLY for development
    }

    res.json(response);
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/auth/verify-otp ────────────────────────────────────────────────
router.post('/verify-otp', validatePhone, async (req, res, next) => {
  try {
    const { phone, otp } = req.body;

    if (!otp || typeof otp !== 'string' || otp.length !== 6) {
      throw new AppError('Invalid OTP format', 400);
    }

    const user = await User.findOne({
      phone,
      $or: [{ tenantId: req.tenantId }, { tenantId: { $exists: false } }, { tenantId: null }],
    }).select('+otp.code +otp.expiresAt +otp.attempts');
    
    if (!user) {
      throw new AppError('No OTP request found for this number', 400);
    }

    // Check attempts (max 5)
    if (user.otp.attempts >= 5) {
      user.otp = { code: null, expiresAt: null, attempts: 0, lastSent: user.otp.lastSent };
      await user.save();
      throw new AppError('Too many failed attempts. Request a new OTP.', 429);
    }

    // Check expiry
    if (!user.otp.expiresAt || new Date() > user.otp.expiresAt) {
      throw new AppError('OTP has expired. Request a new one.', 400);
    }

    // Verify OTP (constant-time comparison to prevent timing attacks)
    const isMatch = crypto.timingSafeEqual(
      Buffer.from(otp.padEnd(6, '0')),
      Buffer.from((user.otp.code || '').padEnd(6, '0'))
    );

    if (!isMatch) {
      user.otp.attempts += 1;
      await user.save();
      throw new AppError(`Invalid OTP. ${5 - user.otp.attempts} attempts remaining.`, 400);
    }

    // OTP verified
    user.isVerified = true;
    user.otp = { code: null, expiresAt: null, attempts: 0, lastSent: null };
    
    // Generate tokens
    user.tenantId = user.tenantId || req.tenantId;
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // Store refresh token (keep max 5 sessions)
    if (!user.refreshTokens) user.refreshTokens = [];
    if (user.refreshTokens.length >= 5) {
      user.refreshTokens = user.refreshTokens.slice(-4);
    }
    user.refreshTokens.push({
      token: refreshToken,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      userAgent: req.headers['user-agent'],
    });

    user.lastActiveAt = new Date();
    await user.save();

    // Set refresh token in httpOnly cookie
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      accessToken,
      user: {
        id: user._id,
        tenantId: user.tenantId,
        phone: user.phone,
        name: user.name,
        role: user.role,
        authorityLevel: user.authorityLevel,
        karma: user.karma,
        isNewUser: !user.name,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/auth/admin-login ───────────────────────────────────────────────
router.post('/admin-login', async (req, res, next) => {
  try {
    const { phone, password } = req.body;
    if (!phone || !password) throw new AppError('Phone and password are required', 400);

    const user = await User.findOne({ phone, role: 'admin' }).select('+passwordHash +refreshTokens');
    if (!user || !(await user.comparePassword(password))) {
      throw new AppError('Invalid credentials or not an admin', 401);
    }

    user.tenantId = user.tenantId || req.tenantId;
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // Limit sessions to 5
    if (!user.refreshTokens) user.refreshTokens = [];
    if (user.refreshTokens.length >= 5) user.refreshTokens = user.refreshTokens.slice(-4);
    
    user.refreshTokens.push({
      token: refreshToken,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      userAgent: req.headers['user-agent'],
    });

    await user.save();

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      accessToken,
      user: { id: user._id, tenantId: user.tenantId, phone: user.phone, name: user.name, role: user.role, authorityLevel: user.authorityLevel },
    });
  } catch (error) { next(error); }
});

// ─── POST /api/auth/request-access ───────────────────────────────────────────
router.post('/request-access', async (req, res, next) => {
  try {
    const {
      orgName, type, contactName, phone, email, pincodes, areaNames,
      description, department, authorityLevel, categoryScopes, departmentScopes,
    } = req.body;
    
    const request = await AccessRequest.create({
      tenantId: req.tenantId,
      orgName, type, contactName, phone, email,
      operatingArea: {
        pincodes: normalizeList(pincodes).filter((p) => /^\d{6}$/.test(p)),
        areaNames: normalizeList(areaNames),
      },
      department,
      authorityLevel: Number(authorityLevel || 0),
      categoryScopes: normalizeList(categoryScopes),
      departmentScopes: normalizeList(departmentScopes),
      description,
    });

    res.status(201).json({ message: 'Request submitted successfully. Admin will contact you.', requestId: request._id });
  } catch (error) { next(error); }
});

// ─── GET /api/auth/access-requests (ADMIN ONLY) ──────────────────────────────
router.get('/access-requests', protect, async (req, res, next) => {
  try {
    if (req.user.role !== 'admin') throw new AppError('Forbidden', 403);
    const { status = 'pending' } = req.query;
    const filter = { $or: [{ tenantId: req.tenantId }, { tenantId: { $exists: false } }, { tenantId: null }] };
    if (status !== 'all') filter.status = status;

    const requests = await AccessRequest.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ requests });
  } catch (error) { next(error); }
});

// ─── PATCH /api/auth/access-requests/:id (ADMIN ONLY) ────────────────────────
router.patch('/access-requests/:id', protect, async (req, res, next) => {
  try {
    if (req.user.role !== 'admin') throw new AppError('Forbidden', 403);
    const { status, adminNote } = req.body;
    
    const request = await AccessRequest.findOne({ _id: req.params.id });
    if (!request) throw new AppError('Request not found', 404);

    if (status === 'approved' && request.status !== 'approved') {
      // 1. Find or create user
      let user = await User.findOne({ phone: request.phone });
      if (!user) {
        user = await User.create({
          phone: request.phone,
          name: request.contactName,
          tenantId: request.tenantId,
          role: 'citizen' // Start as citizen, tag gives powers
        });
      }

      // 2. Create the Group
      const group = await Group.create({
        name: request.orgName,
        tenantId: request.tenantId,
        type: request.type,
        description: request.description,
        department: request.department,
        authorityLevel: request.authorityLevel,
        categoryScopes: request.categoryScopes,
        departmentScopes: request.departmentScopes,
        operatingArea: request.operatingArea,
        isVerified: true,
        createdBy: req.user._id
      });

      // 3. Create TagAssignment for the user
      await TagAssignment.create({
        tenantId: request.tenantId,
        userId: user._id,
        groupId: group._id,
        role: 'admin',
        taggedBy: req.user._id,
        validFrom: new Date(),
        description: 'Access Request Approved'
      });
    }

    request.status = status;
    request.adminNote = adminNote;
    await request.save();

    res.json({ message: `Request marked as ${status}`, request });
  } catch (error) { next(error); }
});

// ─── POST /api/auth/refresh ───────────────────────────────────────────────────
router.post('/refresh', async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;

    if (!refreshToken) {
      throw new AppError('Refresh token required', 401);
    }

    // Verify refresh token
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    
    const user = await User.findById(decoded.id).select('+refreshTokens');
    if (!user) {
      throw new AppError('User not found', 401);
    }

    // Check if refresh token exists in user's token list
    const tokenExists = user.refreshTokens.some((rt) => rt.token === refreshToken);
    if (!tokenExists) {
      // Potential token reuse attack — invalidate all sessions
      user.refreshTokens = [];
      await user.save();
      throw new AppError('Invalid refresh token. All sessions revoked for security.', 401);
    }

    // Generate new tokens
    user.tenantId = user.tenantId || decoded.tenantId || req.tenantId;
    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    // Rotate refresh token
    user.refreshTokens = user.refreshTokens.filter((rt) => rt.token !== refreshToken);
    user.refreshTokens.push({
      token: newRefreshToken,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      userAgent: req.headers['user-agent'],
    });
    await user.save();

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({ accessToken: newAccessToken });
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return next(new AppError('Invalid or expired refresh token', 401));
    }
    next(error);
  }
});

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
router.post('/logout', protect, async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    
    if (refreshToken) {
      const user = await User.findById(req.user._id).select('+refreshTokens');
      if (user) {
        user.refreshTokens = user.refreshTokens.filter((rt) => rt.token !== refreshToken);
        await user.save();
      }
    }

    res.clearCookie('refreshToken');
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
});

// ─── PUT /api/auth/profile ────────────────────────────────────────────────────
router.put('/profile', protect, async (req, res, next) => {
  try {
    const { name, homePincode, homeArea } = req.body;
    const user = req.user;

    if (name) {
      if (typeof name !== 'string' || name.length < 2 || name.length > 60) {
        throw new AppError('Name must be between 2 and 60 characters', 400);
      }
      user.name = name.trim();
    }

    if (req.body.bio !== undefined) {
      if (req.body.bio.length > 250) {
        throw new AppError('Bio cannot exceed 250 characters', 400);
      }
      user.bio = req.body.bio.trim();
    }

    if (homePincode) {
      if (!/^\d{6}$/.test(homePincode)) {
        throw new AppError('Invalid pincode', 400);
      }
      user.location = user.location || {};
      user.location.homePincode = homePincode;
    }

    if (homeArea) {
      user.location = user.location || {};
      user.location.homeArea = homeArea.trim().substring(0, 100);
    }

    await user.save();

    res.json({
      user: {
        id: user._id,
        tenantId: user.tenantId,
        phone: user.phone,
        name: user.name,
        role: user.role,
        authorityLevel: user.authorityLevel,
        karma: user.karma,
        location: user.location,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
router.get('/me', protect, async (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      tenantId: req.user.tenantId,
      phone: req.user.phone,
      name: req.user.name,
      role: req.user.role,
      authorityLevel: req.user.authorityLevel,
      organization: req.user.organization,
      categoryScopes: req.user.categoryScopes,
      departmentScopes: req.user.departmentScopes,
      boundaryCodes: req.user.boundaryCodes,
      karma: req.user.karma,
      location: req.user.location,
      postCount: req.user.postCount,
      joinedAt: req.user.joinedAt,
    },
  });
});

export default router;
