import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { DEFAULT_TENANT_ID } from '../config/governance.js';
import Counter from './Counter.js';

const userSchema = new mongoose.Schema({
  tenantId: {
    type: String,
    default: DEFAULT_TENANT_ID,
    index: true,
    trim: true,
  },
  readableId: {
    type: String,
    unique: true,
    sparse: true,
    index: true,
  },
  phone: {
    type: String,
    required: true,
    unique: true,
    match: [/^\+91[6-9]\d{9}$/, 'Please provide a valid Indian phone number'],
    index: true,
  },
  name: {
    type: String,
    trim: true,
    maxlength: [60, 'Name cannot exceed 60 characters'],
    minlength: [2, 'Name must be at least 2 characters'],
  },
  passwordHash: {
    type: String,
    select: false,
  },
  avatar: {
    type: String,
    default: null,
  },
  role: {
    type: String,
    enum: ['citizen', 'ngo', 'authority', 'admin'],
    default: 'citizen',
  },
  authorityLevel: {
    type: Number,
    min: 0,
    max: 5,
    default: 0,
  },
  categoryScopes: [String],
  departmentScopes: [String],
  boundaryCodes: [String],
  jurisdiction: {
    country: { type: String, default: 'IN' },
    authorityLevel: { type: Number, min: 0, max: 5, default: 0 },
    department: String,
    departmentScopes: [String],
    categoryScopes: [String],
    pincodes: [{ type: String, match: /^\d{6}$/ }],
    areaNames: [String],
    boundaryCodes: [String],
    notes: String,
  },
  karma: {
    points: { type: Number, default: 10, min: 0 },
    tier: {
      type: String,
      enum: ['new_user', 'active', 'trusted', 'ward_champion', 'civic_guardian'],
      default: 'new_user',
    },
    lastActivity: { type: Date, default: Date.now },
  },
  // Karma change history (last 50 entries kept)
  karmaHistory: [{
    amount: { type: Number, required: true },
    reason: { type: String, required: true },
    incidentId: { type: mongoose.Schema.Types.ObjectId },
    createdAt: { type: Date, default: Date.now },
  }],
  consecutiveActiveDays: { type: Number, default: 0 },
  // Return bonus tracking
  returnBonus: {
    active: { type: Boolean, default: false },
    postsRemaining: { type: Number, default: 0 },
  },
  location: {
    homePincode: { type: String, match: [/^\d{6}$/, 'Invalid pincode'] },
    homeArea: String,
    coordinates: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [73.8567, 18.5204] }, // Default to Pune
    },
  },
  urgency: {
    lastUsed: { type: Date, default: null },
    restricted: { type: Boolean, default: false },
    restrictedUntil: { type: Date, default: null },
    misuseCount: { type: Number, default: 0 },
    cooldownEnds: { type: Date, default: null },
  },
  // Organization profile (NGO / Authority)
  organization: {
    name: { type: String, trim: true, maxlength: 120 },
    department: {
      type: String,
      enum: ['roads', 'sanitation', 'health', 'police', 'child_welfare',
             'disaster_management', 'consumer_affairs', 'environment',
             'anti_corruption', 'fire', 'women_welfare', 'general', null],
      default: null,
    },
    authorityLevel: { type: Number, min: 0, max: 5, default: 0 },
    departmentScopes: [String],
    categoryScopes: [String],
    operatingArea: {
      pincodes: [{ type: String, match: /^\d{6}$/ }],
      areaNames: [String],
    },
    skillTags: [{
      type: String,
      enum: ['infrastructure', 'disaster', 'corruption', 'environment',
             'health_food', 'child_safety', 'women_safety', 'crime_safety',
             'consumer_fraud', 'medical_emergency', 'fire_hazard'],
    }],
    volunteers: [{
      name: { type: String, maxlength: 60 },
      phone: String,
      active: { type: Boolean, default: true },
    }],
  },
  otp: {
    code: { type: String, select: false },
    expiresAt: { type: Date, select: false },
    attempts: { type: Number, default: 0, select: false },
    lastSent: { type: Date, select: false },
  },
  refreshTokens: [{
    token: { type: String, select: false },
    expiresAt: Date,
    userAgent: String,
    createdAt: { type: Date, default: Date.now },
  }],
  isVerified: { type: Boolean, default: false },
  isBanned: { type: Boolean, default: false },
  banReason: String,
  postCount: { type: Number, default: 0 },
  joinedAt: { type: Date, default: Date.now },
  lastActiveAt: { type: Date, default: Date.now },
  bio: { type: String, maxlength: 250 },
  activeGroupId: { type: mongoose.Schema.Types.ObjectId, ref: 'Group' },
}, {
  timestamps: true,
  toJSON: {
    transform(doc, ret) {
      delete ret.passwordHash;
      delete ret.otp;
      delete ret.refreshTokens;
      delete ret.__v;
      return ret;
    },
  },
});

// Geospatial index
userSchema.index({ 'location.coordinates': '2dsphere' });
userSchema.index({ tenantId: 1, role: 1 });
userSchema.index({ tenantId: 1, 'organization.department': 1 });
userSchema.index({ tenantId: 1, boundaryCodes: 1 });

// Karma tier calculation
userSchema.methods.updateKarmaTier = function () {
  const pts = this.karma.points;
  if (pts >= 751) this.karma.tier = 'civic_guardian';
  else if (pts >= 501) this.karma.tier = 'ward_champion';
  else if (pts >= 251) this.karma.tier = 'trusted';
  else if (pts >= 101) this.karma.tier = 'active';
  else this.karma.tier = 'new_user';
};

userSchema.methods.getVoteWeight = function () {
  const weights = {
    new_user: 0.5,
    active: 1.0,
    trusted: 1.5,
    ward_champion: 1.8,
    civic_guardian: 2.0,
  };
  return weights[this.karma.tier] || 0.5;
};

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

userSchema.methods.addKarma = function (points, reason = 'system', incidentId = null) {
  // Return bonus: 1.5× gain for first 3 posts after returning from inactivity
  let finalPoints = points;
  if (points > 0 && this.returnBonus?.active && this.returnBonus.postsRemaining > 0) {
    finalPoints = Math.round(points * 1.5);
    this.returnBonus.postsRemaining -= 1;
    if (this.returnBonus.postsRemaining <= 0) {
      this.returnBonus.active = false;
    }
  }

  this.karma.points = Math.max(0, this.karma.points + finalPoints);
  this.updateKarmaTier();
  this.karma.lastActivity = new Date();
  this.lastActiveAt = new Date();

  // Add to history (keep last 50)
  this.karmaHistory.push({ amount: finalPoints, reason, incidentId });
  if (this.karmaHistory.length > 50) {
    this.karmaHistory = this.karmaHistory.slice(-50);
  }
};

// Check if urgency toggle is available
userSchema.methods.canUseUrgency = function () {
  const now = new Date();
  if (this.urgency.restricted && this.urgency.restrictedUntil && this.urgency.restrictedUntil > now) {
    return { allowed: false, reason: 'restricted', until: this.urgency.restrictedUntil };
  }
  if (this.urgency.cooldownEnds && this.urgency.cooldownEnds > now) {
    return { allowed: false, reason: 'cooldown', until: this.urgency.cooldownEnds };
  }
  return { allowed: true };
};

// Record urgency usage
userSchema.methods.useUrgency = function () {
  this.urgency.lastUsed = new Date();
  this.urgency.cooldownEnds = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h cooldown
};

// Penalize urgency misuse
userSchema.methods.penalizeUrgencyMisuse = function () {
  this.urgency.misuseCount += 1;
  this.addKarma(-5, 'urgency_misuse');
  if (this.urgency.misuseCount >= 3) {
    this.urgency.restricted = true;
    this.urgency.restrictedUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  }
};

userSchema.pre('save', async function (next) {
  if (this.isModified('karma.points')) {
    this.updateKarmaTier();
  }
  // Generate readable ID on first save
  if (this.isNew && !this.readableId) {
    try {
      const seq = await Counter.getNextSequence('userId');
      this.readableId = `NS-${seq}`;
    } catch (err) {
      console.warn('[User] Failed to generate readableId, will retry:', err.message);
    }
  }
  next();
});

export default mongoose.model('User', userSchema);
