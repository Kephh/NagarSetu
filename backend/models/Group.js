import mongoose from 'mongoose';

const groupSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
    unique: true,
  },
  description: {
    type: String,
    maxlength: 500,
  },
  type: {
    type: String,
    enum: ['ngo', 'authority'],
    required: true,
  },
  department: {
    type: String,
    enum: ['roads', 'health', 'police', 'child_welfare', 'environment', 'anti_corruption', 'fire', 'women_welfare', 'general'],
    required: function() { return this.type === 'authority'; }
  },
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
groupSchema.index({ 'operatingArea.pincodes': 1 });

export default mongoose.model('Group', groupSchema);
