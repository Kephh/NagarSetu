import mongoose from 'mongoose';

const commentSchema = new mongoose.Schema({
  incident: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Incident',
    required: true,
    index: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  text: {
    type: String,
    required: true,
    trim: true,
    maxlength: [500, 'Comment cannot exceed 500 characters'],
    minlength: [1, 'Comment cannot be empty'],
  },
  isOfficial: {
    type: Boolean,
    default: false,
  },
  officialRole: {
    type: String,
    enum: ['ngo', 'authority', null],
    default: null,
  },
}, {
  timestamps: true,
});

commentSchema.index({ incident: 1, createdAt: -1 });

export default mongoose.model('Comment', commentSchema);
