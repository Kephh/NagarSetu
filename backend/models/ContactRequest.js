import mongoose from 'mongoose';
import { DEFAULT_TENANT_ID } from '../config/governance.js';

const contactRequestSchema = new mongoose.Schema({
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
  },
  requester: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  poster: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'declined'],
    default: 'pending',
  },
  requesterRole: {
    type: String,
    enum: ['ngo', 'authority', 'admin'],
    required: true,
  },
  reason: {
    type: String,
    maxlength: 500,
    default: '',
  },
  requestedAt: {
    type: Date,
    default: Date.now,
  },
  respondedAt: Date,
  // Write-only message log — only platform admin can read
  messages: [{
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    text: { type: String, maxlength: 1000 },
    createdAt: { type: Date, default: Date.now },
  }],
}, {
  timestamps: true,
});

// One pending request per requester per incident
contactRequestSchema.index({ incident: 1, requester: 1 });
contactRequestSchema.index({ poster: 1, status: 1 });

export default mongoose.model('ContactRequest', contactRequestSchema);
