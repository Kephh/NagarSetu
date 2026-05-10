import mongoose from 'mongoose';

const voteSchema = new mongoose.Schema({
  incident: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Incident',
    required: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  type: {
    type: String,
    enum: ['confirm', 'dispute'],
    required: true,
  },
  weight: {
    type: Number,
    default: 1,
  },
  // Proximity at time of vote
  distanceKm: {
    type: Number,
    default: null,
  },
  proximityMultiplier: {
    type: Number,
    default: 1,
  },
  // "I am here now" on-site verification
  isHereNow: {
    type: Boolean,
    default: false,
  },
  verifiedPresence: {
    type: Boolean,
    default: false,
  },
  isPhysicallyPresent: {
    type: Boolean,
    default: false,
  },
  // Vote change tracking
  isLocked: {
    type: Boolean,
    default: false,
  },
  lockedAt: Date,
  changedAt: Date,
  previousType: String,
}, {
  timestamps: true,
});

// One vote per user per incident
voteSchema.index({ incident: 1, user: 1 }, { unique: true });
voteSchema.index({ incident: 1, type: 1 });

// Auto-lock after 30 minutes
voteSchema.methods.checkLock = function () {
  if (!this.isLocked && this.createdAt) {
    const thirtyMinutes = 30 * 60 * 1000;
    if (Date.now() - this.createdAt.getTime() > thirtyMinutes) {
      this.isLocked = true;
      this.lockedAt = new Date();
    }
  }
  return this.isLocked;
};

export default mongoose.model('Vote', voteSchema);
