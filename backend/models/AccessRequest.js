import mongoose from 'mongoose';
import { DEFAULT_TENANT_ID } from '../config/governance.js';

const accessRequestSchema = new mongoose.Schema({
  tenantId: {
    type: String,
    default: DEFAULT_TENANT_ID,
    index: true,
    trim: true,
  },
  orgName: {
    type: String,
    required: true,
    trim: true,
  },
  type: {
    type: String,
    enum: ['ngo', 'authority'],
    required: true,
  },
  contactName: {
    type: String,
    required: true,
  },
  phone: {
    type: String,
    required: true,
    match: [/^\+91[6-9]\d{9}$/, 'Please provide a valid Indian phone number'],
  },
  email: String,
  operatingArea: {
    pincodes: [String],
    areaNames: [String],
  },
  department: String,
  authorityLevel: {
    type: Number,
    min: 0,
    max: 5,
    default: 0,
  },
  categoryScopes: [String],
  departmentScopes: [String],
  boundaryCodes: [String],
  description: String,
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
  },
  adminNote: String,
}, {
  timestamps: true,
});

export default mongoose.model('AccessRequest', accessRequestSchema);
