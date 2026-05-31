import mongoose from 'mongoose';
import { DEFAULT_TENANT_ID } from '../config/governance.js';

const groupSchema = new mongoose.Schema({
  tenantId: {
    type: String,
    default: DEFAULT_TENANT_ID,
    index: true,
    trim: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  description: {
    type: String,
    maxlength: 500,
  },
  type: {
    type: String,
    enum: ['community', 'ngo', 'authority'],
    required: true,
  },
  department: {
    type: String,
    enum: ['roads', 'sanitation', 'health', 'police', 'child_welfare',
      'disaster_management', 'consumer_affairs', 'environment',
      'anti_corruption', 'fire', 'women_welfare', 'general'],
    required: function() { return this.type === 'authority'; }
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
  operatingArea: {
    pincodes: [{ type: String, match: /^\d{6}$/ }],
    areaNames: [String],
  },
  members: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    role: { type: String, enum: ['admin', 'staff', 'member'], default: 'member' },
    joinedAt: { type: Date, default: Date.now }
  }],
  settings: {
    maxAdmins: { type: Number, default: 3 },
    sessionLimit: { type: Number, default: 5 },
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  }
}, {
  timestamps: true,
});

groupSchema.index({ name: 'text' });
groupSchema.index({ tenantId: 1, name: 1 }, { unique: true });
groupSchema.index({ 'operatingArea.pincodes': 1 });
groupSchema.index({ tenantId: 1, type: 1, department: 1 });
groupSchema.index({ tenantId: 1, boundaryCodes: 1 });

export default mongoose.model('Group', groupSchema);
