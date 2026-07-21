import express from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import AccessRequest from '../models/AccessRequest.js';
import { AppError } from '../middleware/error.js';
import { protect, authorize } from '../middleware/auth.js';
import { validatePhone } from '../middleware/validate.js';

const router = express.Router();

// Generate OTP
function generateOTP() {
  return crypto.randomInt(100000, 999999).toString();
}

// Generate JWT access token
function generateAccessToken(userId) {
  return jwt.sign({ id: String(userId) }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  });
}

// Generate refresh token
function generateRefreshToken(userId) {
  return jwt.sign({ id: String(userId), type: 'refresh' }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  });
}

function normalizePhone(phone) {
  if (!phone || typeof phone !== 'string') return null;
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (!/^\+91[6-9]\d{9}$/.test(cleaned)) return null;
  return cleaned;
}

function parsePincodes(pincodes) {
  const raw = Array.isArray(pincodes) ? pincodes : String(pincodes || '').split(',');
  const normalized = raw
    .map((p) => String(p || '').trim())
    .filter(Boolean)
    .filter((p) => /^\d{6}$/.test(p));
  return Array.from(new Set(normalized));
}

// ─── POST /api/auth/send-otp ──────────────────────────────────────────────────
router.post('/send-otp', validatePhone, async (req, res, next) => {
  try {
    const { phone } = req.body;
    
    // Find or create user
    let user = await User.findOne({ phone }).select('+otp.code +otp.expiresAt +otp.attempts +otp.lastSent');
    
    if (!user) {
      user = new User({ phone });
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

    const user = await User.findOne({ phone }).select('+otp.code +otp.expiresAt +otp.attempts');
    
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
    const userId = String(user._id);
    const accessToken = generateAccessToken(userId);
    const refreshToken = generateRefreshToken(userId);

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
        phone: user.phone,
        name: user.name,
        role: user.role,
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

    const userId = String(user._id);
    const accessToken = generateAccessToken(userId);
    const refreshToken = generateRefreshToken(userId);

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
      user: { id: user._id, phone: user.phone, name: user.name, role: user.role },
    });
  } catch (error) { next(error); }
});

// ─── POST /api/auth/request-access ───────────────────────────────────────────
router.post('/request-access', async (req, res, next) => {
  try {
    const { orgName, type, contactName, phone, email, pincodes, description } = req.body;

    if (!orgName || typeof orgName !== 'string' || orgName.trim().length < 2) {
      throw new AppError('Organization name is required', 400);
    }
    if (!contactName || typeof contactName !== 'string' || contactName.trim().length < 2) {
      throw new AppError('Contact name is required', 400);
    }
    if (!['ngo', 'authority'].includes(type)) {
      throw new AppError('Invalid organization type', 400);
    }

    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) {
      throw new AppError('Invalid Indian phone number. Use format: +91XXXXXXXXXX', 400);
    }

    const parsedPincodes = parsePincodes(pincodes);
    if (parsedPincodes.length === 0) {
      throw new AppError('At least one valid 6-digit pincode is required', 400);
    }

    const recentPending = await AccessRequest.findOne({
      phone: normalizedPhone,
      type,
      status: 'pending',
    }).sort({ createdAt: -1 });

    if (recentPending) {
      return res.status(200).json({
        message: 'A pending request already exists for this phone and organization type.',
        requestId: recentPending._id,
        status: recentPending.status,
      });
    }

    const request = await AccessRequest.create({
      orgName: orgName.trim(),
      type,
      contactName: contactName.trim(),
      phone: normalizedPhone,
      email: typeof email === 'string' ? email.trim().toLowerCase() : '',
      operatingArea: { pincodes: parsedPincodes },
      description: typeof description === 'string' ? description.trim() : '',
    });

    res.status(201).json({ message: 'Request submitted successfully. Admin will contact you.', requestId: request._id });
  } catch (error) { next(error); }
});

// ─── GET /api/auth/request-access/status ─────────────────────────────────────
router.get('/request-access/status', async (req, res, next) => {
  try {
    const { requestId, phone } = req.query;
    if (!requestId && !phone) {
      throw new AppError('Provide requestId or phone', 400);
    }

    const query = {};
    if (requestId) query._id = requestId;
    if (phone) {
      const normalizedPhone = normalizePhone(String(phone));
      if (!normalizedPhone) {
        throw new AppError('Invalid Indian phone number. Use format: +91XXXXXXXXXX', 400);
      }
      query.phone = normalizedPhone;
    }

    const request = await AccessRequest.findOne(query)
      .sort({ createdAt: -1 })
      .select('orgName type contactName phone status adminNote createdAt updatedAt reviewedAt');

    if (!request) {
      throw new AppError('No access request found for the given details', 404);
    }

    res.json({ request });
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/auth/access-requests (admin) ───────────────────────────────────
router.get('/access-requests', protect, authorize('admin'), async (req, res, next) => {
  try {
    const { status = 'pending', page = 1, limit = 20, q = '' } = req.query;
    const p = Math.max(1, parseInt(page, 10));
    const l = Math.min(100, Math.max(1, parseInt(limit, 10)));

    const filter = {};
    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
      filter.status = status;
    }
    if (q && String(q).trim()) {
      const s = String(q).trim();
      filter.$or = [
        { orgName: { $regex: s, $options: 'i' } },
        { contactName: { $regex: s, $options: 'i' } },
        { phone: { $regex: s, $options: 'i' } },
      ];
    }

    const [requests, total] = await Promise.all([
      AccessRequest.find(filter)
        .sort({ createdAt: -1 })
        .skip((p - 1) * l)
        .limit(l)
        .populate('reviewedBy', 'name phone role')
        .populate('provisionedUser', 'name phone role organization'),
      AccessRequest.countDocuments(filter),
    ]);

    res.json({
      requests,
      pagination: {
        page: p,
        limit: l,
        total,
        pages: Math.ceil(total / l),
      },
    });
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/auth/access-requests/:id/approve (admin) ─────────────────────
router.post('/access-requests/:id/approve', protect, authorize('admin'), async (req, res, next) => {
  try {
    const request = await AccessRequest.findById(req.params.id);
    if (!request) throw new AppError('Access request not found', 404);
    if (request.status !== 'pending') throw new AppError('Only pending requests can be approved', 400);

    const passwordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);

    let user = await User.findOne({ phone: request.phone }).select('+passwordHash');
    if (!user) {
      user = new User({ phone: request.phone });
    }

    const department = request.type === 'authority'
      ? (req.body.department || user.organization?.department || 'general')
      : null;

    user.name = request.contactName;
    user.role = request.type;
    user.passwordHash = passwordHash;
    user.isVerified = true;
    user.organization = {
      ...(user.organization || {}),
      name: request.orgName,
      department,
      operatingArea: {
        pincodes: request.operatingArea?.pincodes || [],
        areaNames: request.operatingArea?.areaNames || [],
      },
      skillTags: Array.isArray(req.body.skillTags) ? req.body.skillTags : (user.organization?.skillTags || []),
    };

    await user.save();

    request.status = 'approved';
    request.adminNote = typeof req.body.adminNote === 'string' ? req.body.adminNote.trim() : request.adminNote;
    request.reviewedBy = req.user._id;
    request.reviewedAt = new Date();
    request.provisionedUser = user._id;
    await request.save();

    res.json({
      message: 'Access request approved and official account provisioned. User can sign in with OTP on the regular login screen.',
      requestId: request._id,
      user: {
        id: user._id,
        phone: user.phone,
        role: user.role,
        name: user.name,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/auth/access-requests/:id/reject (admin) ──────────────────────
router.post('/access-requests/:id/reject', protect, authorize('admin'), async (req, res, next) => {
  try {
    const request = await AccessRequest.findById(req.params.id);
    if (!request) throw new AppError('Access request not found', 404);
    if (request.status !== 'pending') throw new AppError('Only pending requests can be rejected', 400);

    const adminNote = typeof req.body.adminNote === 'string' ? req.body.adminNote.trim() : '';
    if (!adminNote) {
      throw new AppError('Rejection note is required', 400);
    }

    request.status = 'rejected';
    request.adminNote = adminNote;
    request.reviewedBy = req.user._id;
    request.reviewedAt = new Date();
    await request.save();

    res.json({
      message: 'Access request rejected.',
      requestId: request._id,
      status: request.status,
    });
  } catch (error) {
    next(error);
  }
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
    const newAccessToken = generateAccessToken(user._id);
    const newRefreshToken = generateRefreshToken(user._id);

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
        phone: user.phone,
        name: user.name,
        role: user.role,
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
      phone: req.user.phone,
      name: req.user.name,
      role: req.user.role,
      karma: req.user.karma,
      location: req.user.location,
      postCount: req.user.postCount,
      joinedAt: req.user.joinedAt,
    },
  });
});

export default router;
