import mongoose from 'mongoose';

export const FEATURE_NAMES = [
  'bias',
  'differentPoster',
  'samePoster',
  'sameCategory',
  'categoryAffinity',
  'samePincode',
  'locationProximity',
  'recencyOverlap',
  'severityGap',
  'extremeSeverityOpposition',
  'opposingText',
  'textSimilarity',
  'duplicateLike',
  'bothProblem',
];

export const DEFAULT_THRESHOLD = 0.58;
export const DEFAULT_LEARNING_RATE = 0.08;

// Seeded priors keep the feature useful before the community has voted.
export const DEFAULT_WEIGHTS = {
  bias: -2.25,
  differentPoster: 0.7,
  samePoster: -2.5,
  sameCategory: 0.55,
  categoryAffinity: 0.75,
  samePincode: 0.3,
  locationProximity: 1.8,
  recencyOverlap: 0.8,
  severityGap: 1.0,
  extremeSeverityOpposition: 1.1,
  opposingText: 2.35,
  textSimilarity: -0.25,
  duplicateLike: -1.5,
  bothProblem: -1.1,
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const sigmoid = (value) => 1 / (1 + Math.exp(-clamp(value, -30, 30)));

function plainWeights(weights) {
  if (!weights) return {};
  if (weights instanceof Map) return Object.fromEntries(weights.entries());
  return { ...weights };
}

function dotProduct(weights, features) {
  return FEATURE_NAMES.reduce((total, name) => {
    const weight = Number.isFinite(weights[name]) ? weights[name] : DEFAULT_WEIGHTS[name] || 0;
    const feature = Number.isFinite(features[name]) ? features[name] : 0;
    return total + weight * feature;
  }, 0);
}

const contradictionModelSchema = new mongoose.Schema({
  name: {
    type: String,
    default: 'default',
    unique: true,
    index: true,
  },
  pretrainingVersion: {
    type: String,
    default: 'seed-v1',
  },
  threshold: {
    type: Number,
    default: DEFAULT_THRESHOLD,
    min: 0.1,
    max: 0.95,
  },
  learningRate: {
    type: Number,
    default: DEFAULT_LEARNING_RATE,
    min: 0.005,
    max: 0.5,
  },
  weights: {
    type: Map,
    of: Number,
    default: () => ({ ...DEFAULT_WEIGHTS }),
  },
  trainingStats: {
    examples: { type: Number, default: 0 },
    positives: { type: Number, default: 0 },
    negatives: { type: Number, default: 0 },
    userSignals: { type: Number, default: 0 },
    lastTrainedAt: { type: Date, default: null },
  },
  recentExamples: [{
    incident: { type: mongoose.Schema.Types.ObjectId, ref: 'Incident' },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'Incident' },
    label: { type: Number, enum: [0, 1], required: true },
    prediction: Number,
    sampleWeight: Number,
    source: String,
    selectedSide: String,
    features: mongoose.Schema.Types.Mixed,
    createdAt: { type: Date, default: Date.now },
  }],
}, {
  timestamps: true,
});

contradictionModelSchema.statics.getActive = async function () {
  let model = await this.findOne({ name: 'default' });

  if (!model) {
    return this.create({
      name: 'default',
      weights: { ...DEFAULT_WEIGHTS },
      threshold: DEFAULT_THRESHOLD,
      learningRate: DEFAULT_LEARNING_RATE,
    });
  }

  const weights = plainWeights(model.weights);
  let changed = false;
  for (const [name, defaultValue] of Object.entries(DEFAULT_WEIGHTS)) {
    if (!Number.isFinite(weights[name])) {
      weights[name] = defaultValue;
      changed = true;
    }
  }

  if (changed) {
    model.weights = weights;
    await model.save();
  }

  return model;
};

contradictionModelSchema.methods.score = function (features) {
  const weights = plainWeights(this.weights);
  const rawScore = dotProduct(weights, features);
  return {
    probability: sigmoid(rawScore),
    rawScore,
  };
};

contradictionModelSchema.methods.train = function (features, label, options = {}) {
  const weights = { ...DEFAULT_WEIGHTS, ...plainWeights(this.weights) };
  const prediction = this.score(features).probability;
  const sampleWeight = clamp(Number(options.sampleWeight) || 1, 0.25, 5);
  const learningRate = Number.isFinite(this.learningRate) ? this.learningRate : DEFAULT_LEARNING_RATE;
  const error = clamp(label, 0, 1) - prediction;

  for (const name of FEATURE_NAMES) {
    const value = Number.isFinite(features[name]) ? features[name] : 0;
    weights[name] = clamp(weights[name] + learningRate * sampleWeight * error * value, -6, 6);
  }

  this.weights = weights;
  this.trainingStats.examples += 1;
  if (label === 1) this.trainingStats.positives += 1;
  else this.trainingStats.negatives += 1;
  if (options.source === 'contradiction_vote') this.trainingStats.userSignals += 1;
  this.trainingStats.lastTrainedAt = new Date();

  this.recentExamples.push({
    incident: options.incidentId,
    candidate: options.candidateId,
    label,
    prediction,
    sampleWeight,
    source: options.source || 'system',
    selectedSide: options.selectedSide,
    features,
  });

  if (this.recentExamples.length > 100) {
    this.recentExamples = this.recentExamples.slice(-100);
  }

  return { prediction };
};

export default mongoose.model('ContradictionModel', contradictionModelSchema);
