import mongoose from 'mongoose';

const accessRequestSchema = new mongoose.Schema({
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
  description: String,
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
  },
  adminNote: String,
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  reviewedAt: {
    type: Date,
    default: null,
  },
  provisionedUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
}, {
  timestamps: true,
});

accessRequestSchema.index({ phone: 1, status: 1, createdAt: -1 });

export default mongoose.model('AccessRequest', accessRequestSchema);
