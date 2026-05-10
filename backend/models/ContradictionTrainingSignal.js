import mongoose from 'mongoose';

const contradictionTrainingSignalSchema = new mongoose.Schema({
  incident: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Incident',
    required: true,
    index: true,
  },
  candidate: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Incident',
    required: true,
    index: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  label: {
    type: Number,
    enum: [0, 1],
    required: true,
    default: 1,
  },
  features: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  sampleWeight: {
    type: Number,
    default: 1,
    min: 0.25,
    max: 5,
  },
  source: {
    type: String,
    default: 'contradiction_vote',
    index: true,
  },
  selectedSide: {
    type: String,
    enum: ['this', 'other', null],
    default: null,
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'processed', 'failed'],
    default: 'pending',
    index: true,
  },
  runId: {
    type: String,
    default: null,
    index: true,
  },
  processedAt: {
    type: Date,
    default: null,
  },
  error: {
    type: String,
    default: null,
  },
}, {
  timestamps: true,
});

contradictionTrainingSignalSchema.index({ status: 1, createdAt: 1 });
contradictionTrainingSignalSchema.index({ incident: 1, candidate: 1, user: 1, createdAt: -1 });

export default mongoose.model('ContradictionTrainingSignal', contradictionTrainingSignalSchema);
