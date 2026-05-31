import mongoose from 'mongoose';
import { DEFAULT_TENANT_ID } from '../config/governance.js';

const statusUpdateSchema = new mongoose.Schema({
  tenantId: {
    type: String,
    default: DEFAULT_TENANT_ID,
    index: true,
    trim: true,
  },
  incident: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Incident',
    required: true,
    index: true,
  },
  fromStatus: {
    type: String,
    required: true,
  },
  toStatus: {
    type: String,
    required: true,
  },
  changedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  role: {
    type: String,
    enum: ['citizen', 'ngo', 'authority', 'admin', 'system'],
    required: true,
  },
  note: {
    type: String,
    maxlength: 1000,
    default: '',
  },
  photo: {
    url: String,
  },
  // Dispatch/assignment info
  assignedTo: {
    name: String,
    internal: { type: Boolean, default: true }, // internal = not shown publicly
  },
  department: String,
  slaDeadline: Date,
  isFieldReport: { type: Boolean, default: false },
}, {
  timestamps: true,
});

statusUpdateSchema.index({ incident: 1, createdAt: 1 });

export default mongoose.model('StatusUpdate', statusUpdateSchema);
