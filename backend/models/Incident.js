import mongoose from 'mongoose';
import stringSimilarity from 'string-similarity';
import { findBestContradiction } from '../services/contradictionLearning.js';
import { DEFAULT_TENANT_ID } from '../config/governance.js';

const CATEGORIES = [
  'infrastructure', 'disaster', 'corruption', 'environment',
  'health_food', 'child_safety', 'women_safety', 'crime_safety',
  'consumer_fraud', 'medical_emergency', 'fire_hazard', 'other',
];

const SEVERITIES = ['low', 'medium', 'high', 'critical'];

const STATUSES = [
  'reported', 'under_review', 'dispatched', 'escalated',
  'in_progress', 'resolved', 'verified', 'closed',
];

// Categories that enforce minimum severity
const SEVERITY_FLOORS = {
  disaster: 'high',
  corruption: 'high',
  health_food: 'medium',
  child_safety: 'high',
  women_safety: 'high',
  crime_safety: 'high',
  consumer_fraud: 'medium',
  medical_emergency: 'critical',
  fire_hazard: 'critical',
};

const incidentSchema = new mongoose.Schema({
  tenantId: {
    type: String,
    default: DEFAULT_TENANT_ID,
    index: true,
    trim: true,
  },
  title: {
    type: String,
    required: [true, 'Title is required'],
    trim: true,
    maxlength: [150, 'Title cannot exceed 150 characters'],
    minlength: [5, 'Title must be at least 5 characters'],
  },
  description: {
    type: String,
    trim: true,
    maxlength: [2000, 'Description cannot exceed 2000 characters'],
    default: '',
  },
  category: {
    type: String,
    required: [true, 'Category is required'],
    enum: CATEGORIES,
  },
  subcategory: {
    type: String,
    trim: true,
    maxlength: 50,
  },
  severity: {
    type: String,
    required: true,
    enum: SEVERITIES,
  },
  effectiveSeverity: {
    type: String,
    enum: SEVERITIES,
  },
  isUrgent: {
    type: Boolean,
    default: false,
  },
  status: {
    type: String,
    enum: STATUSES,
    default: 'reported',
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      required: true,
    },
    coordinates: {
      type: [Number], // [lng, lat]
      required: true,
    },
  },
  areaName: {
    type: String,
    required: [true, 'Area name is required'],
    trim: true,
    maxlength: 200,
  },
  pincode: {
    type: String,
    match: [/^\d{6}$/, 'Invalid pincode'],
  },
  ward: String,
  boundaryCodes: [String],
  department: {
    type: String,
    index: true,
    default: 'general',
  },
  targetDepartments: [String],
  visibilityDepartments: [String],
  routing: {
    primaryDepartment: String,
    supportDepartments: [String],
    routeReason: String,
    routedAt: Date,
    confidence: { type: Number, default: 1 },
    ml: {
      status: { type: String, enum: ['pending', 'complete', 'skipped', 'failed'], default: 'pending' },
      lastCheckedAt: Date,
      summary: mongoose.Schema.Types.Mixed,
    },
  },
  // Privacy
  poster: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  isAnonymous: {
    type: Boolean,
    default: false,
  },
  showPosterName: {
    type: Boolean,
    default: false,
  },
  anonymousId: {
    type: String,
    default: null,
  },
  isSensitive: {
    type: Boolean,
    default: false,
  },
  // Media
  photo: {
    url: String,
    thumbnail: String,
  },
  video: {
    url: String,
    thumbnail: String,
    duration: Number,
  },
  // Voting
  confirmCount: { type: Number, default: 0 },
  disputeCount: { type: Number, default: 0 },
  weightedConfirms: { type: Number, default: 0 },
  weightedDisputes: { type: Number, default: 0 },
  // On-site verification
  verifiedByPresent: { type: Number, default: 0 },
  // Comments
  commentCount: { type: Number, default: 0 },
  // Followers
  followers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }],
  followerCount: { type: Number, default: 0 },
  // ─── Contradiction system ───
  hasContradiction: { type: Boolean, default: false },
  contradictingIncident: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Incident',
  },
  contradictionGroup: { type: String, index: true },
  credibilityScore: { type: Number, default: 0 },
  isPrimary: { type: Boolean, default: true },
  contradictionConfidence: { type: Number, default: 0 },
  contradictionDetectedBy: {
    type: String,
    enum: ['adaptive_model', 'manual', 'heuristic', null],
    default: null,
  },
  // ─── Duplicate Detection (Hotspot Heuristics) ───
  isDuplicate: { type: Boolean, default: false },
  duplicateOf: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Incident',
  },
  // ─── Resolution ───
  resolvedAt: Date,
  resolvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  resolutionProof: {
    url: String,
    note: String,
  },
  resolutionTimeHours: Number,
  resolutionSide: {
    type: String,
    enum: ['confirmed', 'disputed', null],
    default: null,
  },
  karmaSettled: { type: Boolean, default: false },
  // ─── Workflow ───
  assignedTo: {
    ngo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    authority: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    officer: { name: String },
    department: String,
  },
  sla: {
    acknowledgeDue: Date,
    resolveDue: Date,
    breached: { type: Boolean, default: false },
    breachCount: { type: Number, default: 0 },
  },
  escalatedFrom: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  escalationNote: { type: String, maxlength: 1000 },
  reassignedOnce: { type: Boolean, default: false },
  closedReason: { type: String, maxlength: 500 },
  // Feed scoring
  feedScore: { type: Number, default: 0 },
  // Moderation
  flags: [{
    flaggedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reason: { type: String, enum: ['fake', 'hate_speech', 'privacy_violation', 'spam'] },
    createdAt: { type: Date, default: Date.now },
  }],
  flagCount: { type: Number, default: 0 },
  isHidden: { type: Boolean, default: false },
  isLocationManual: { type: Boolean, default: false },
  // Archival
  isArchived: { type: Boolean, default: false },
  archivedAt: Date,
}, {
  timestamps: true,
});

// Geospatial index for map and proximity
incidentSchema.index({ location: '2dsphere' });
incidentSchema.index({ category: 1, status: 1 });
incidentSchema.index({ tenantId: 1, category: 1, status: 1 });
incidentSchema.index({ tenantId: 1, department: 1, status: 1 });
incidentSchema.index({ tenantId: 1, targetDepartments: 1, status: 1 });
incidentSchema.index({ tenantId: 1, boundaryCodes: 1, status: 1 });
incidentSchema.index({ pincode: 1 });
incidentSchema.index({ areaName: 'text', title: 'text', description: 'text' });
incidentSchema.index({ feedScore: -1, createdAt: -1 });
incidentSchema.index({ poster: 1, createdAt: -1 });

// Apply severity floors before saving
incidentSchema.pre('save', function (next) {
  const floor = SEVERITY_FLOORS[this.category];
  if (floor) {
    const severityOrder = { low: 0, medium: 1, high: 2, critical: 3 };
    if (severityOrder[this.severity] < severityOrder[floor]) {
      this.effectiveSeverity = floor;
    } else {
      this.effectiveSeverity = this.severity;
    }
  } else {
    this.effectiveSeverity = this.severity;
  }
  
  // Calculate feed score
  this.feedScore = this.calculateFeedScore();
  next();
});

incidentSchema.methods.calculateFeedScore = function () {
  const severityWeights = { low: 1, medium: 2, high: 3, critical: 4 };
  const sev = severityWeights[this.effectiveSeverity || this.severity] || 1;
  
  const urgencyBonus = this.isUrgent ? 10 : 0;
  
  // Recency factor
  const createdTime = this.createdAt ? this.createdAt.getTime() : Date.now();
  const ageHours = (Date.now() - createdTime) / (1000 * 60 * 60);
  let recency = 0;
  if (ageHours <= 6) recency = 8;
  else if (ageHours <= 24) recency = 4;
  else if (ageHours <= 48) recency = 2;
  
  const voteScore = (this.weightedConfirms || 0) - (this.weightedDisputes || 0);
  const presenceBonus = Math.min(this.verifiedByPresent || 0, 5) * 2; // up to +10 for on-site verifiers
  
  return (sev * 10) + urgencyBonus + recency + voteScore + presenceBonus;
};

// Check for contradicting posts with the adaptive pretrained scorer.
incidentSchema.statics.checkContradiction = async function (incident) {
  return findBestContradiction(this, incident);
};

// Check for duplicates within 200m and 48h using string similarity
incidentSchema.statics.checkDuplicate = async function (incident) {
  const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);

  const nearby = await this.find({
    _id: { $ne: incident._id },
    $or: [
      { tenantId: incident.tenantId || DEFAULT_TENANT_ID },
      { tenantId: { $exists: false } },
      { tenantId: null },
    ],
    status: { $in: ['reported', 'under_review'] },
    createdAt: { $gte: fortyEightHoursAgo },
    category: incident.category, // Duplicates must be same category
    location: {
      $near: {
        $geometry: incident.location,
        $maxDistance: 200, // 200 meters
      },
  },
  }).limit(10);

  if (nearby.length === 0) return null;

  const incidentText = `${incident.title} ${incident.description}`.toLowerCase();

  for (const other of nearby) {
    const otherText = `${other.title} ${other.description}`.toLowerCase();
    const similarity = stringSimilarity.compareTwoStrings(incidentText, otherText);
    
    // Heuristic: If similarity > 60%, it's likely a duplicate
    if (similarity > 0.6) {
      return other;
    }
  }
  return null;
};

export default mongoose.model('Incident', incidentSchema);
export { CATEGORIES, SEVERITIES, STATUSES, SEVERITY_FLOORS };
