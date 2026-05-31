import mongoose from 'mongoose';
import { DEFAULT_TENANT_ID } from '../config/governance.js';

const tagAssignmentSchema = new mongoose.Schema({
  tenantId: {
    type: String,
    default: DEFAULT_TENANT_ID,
    index: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  groupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Group',
    required: true,
  },
  role: {
    type: String,
    enum: ['admin', 'staff', 'member'],
    default: 'member',
  },
  taggedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  validFrom: {
    type: Date,
    default: Date.now,
  },
  validTo: {
    type: Date,
    default: null, // null = indefinite
  },
  description: {
    type: String,
    maxlength: 500,
    default: '',
  },
  status: {
    type: String,
    enum: ['active', 'expired', 'revoked', 'pending'],
    default: 'active',
  },
  revokedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  revokedAt: {
    type: Date,
    default: null,
  },
  revokeReason: {
    type: String,
    maxlength: 300,
    default: null,
  },
}, {
  timestamps: true,
});

// Compound indexes for common queries
tagAssignmentSchema.index({ userId: 1, status: 1 });
tagAssignmentSchema.index({ groupId: 1, status: 1 });
tagAssignmentSchema.index({ tenantId: 1, groupId: 1, status: 1 });
tagAssignmentSchema.index({ tenantId: 1, userId: 1, groupId: 1 });
tagAssignmentSchema.index({ status: 1, validTo: 1 }); // For expiry checks

// Check if a tag is currently valid
tagAssignmentSchema.methods.isCurrentlyValid = function () {
  if (this.status !== 'active') return false;
  const now = new Date();
  if (this.validFrom && now < this.validFrom) return false;
  if (this.validTo && now > this.validTo) return false;
  return true;
};

export default mongoose.model('TagAssignment', tagAssignmentSchema);
