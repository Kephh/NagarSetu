import stringSimilarity from 'string-similarity';
import ContradictionModel from '../models/ContradictionModel.js';
import ContradictionTrainingSignal from '../models/ContradictionTrainingSignal.js';

const DETECTION_RADIUS_METERS = 500;
const DETECTION_WINDOW_HOURS = 72;

const SEVERITY_RANK = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

const CATEGORY_GROUPS = [
  ['infrastructure', 'disaster', 'environment', 'fire_hazard'],
  ['health_food', 'medical_emergency'],
  ['child_safety', 'women_safety', 'crime_safety'],
  ['consumer_fraud', 'corruption'],
];

const PROBLEM_TERMS = [
  'accident', 'blocked', 'blockage', 'broken', 'bribe', 'bribery', 'burning',
  'caved', 'collapsed', 'contaminated', 'corruption', 'danger', 'dangerous',
  'dirty', 'dump', 'fire', 'flood', 'flooded', 'flooding', 'garbage', 'hazard',
  'illegal', 'injured', 'leak', 'overflow', 'pothole', 'risk', 'sewage',
  'smoke', 'stuck', 'unsafe', 'waterlog', 'waterlogged', 'waterlogging',
  'khadda', 'kachra',
];

const CLEAR_TERMS = [
  'all good', 'clear', 'cleared', 'clean', 'false alarm', 'fine', 'fixed',
  'normal', 'nothing', 'open', 'passable', 'repaired', 'resolved', 'safe',
  'working',
];

const NEGATED_PROBLEM_RE = /\b(no|not|never|without)\s+(accident|blockage|danger|fire|flood|flooding|garbage|hazard|issue|leak|pothole|problem|sewage|smoke|traffic|water|waterlog|waterlogging)\b/;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasTerm(text, terms) {
  return terms.some((term) => new RegExp(`(^|\\W)${escapeRegex(term)}($|\\W)`, 'i').test(text));
}

function normalizeText(value = '') {
  return String(value)
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .toLowerCase();
}

function incidentText(incident) {
  return normalizeText(`${incident.title || ''} ${incident.description || ''}`);
}

function claimSignals(incident) {
  const text = incidentText(incident);
  const negatedProblem = NEGATED_PROBLEM_RE.test(text);
  const clear = negatedProblem || hasTerm(text, CLEAR_TERMS);
  const problem = hasTerm(text, PROBLEM_TERMS) && !negatedProblem;

  return { clear, problem };
}

function getCoordinates(incident) {
  const coords = incident?.location?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const [lng, lat] = coords.map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function distanceMeters(a, b) {
  const aCoords = getCoordinates(a);
  const bCoords = getCoordinates(b);
  if (!aCoords || !bCoords) return Number.POSITIVE_INFINITY;

  const earthRadiusMeters = 6371000;
  const dLat = (bCoords.lat - aCoords.lat) * Math.PI / 180;
  const dLng = (bCoords.lng - aCoords.lng) * Math.PI / 180;
  const lat1 = aCoords.lat * Math.PI / 180;
  const lat2 = bCoords.lat * Math.PI / 180;

  const haversine = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function categoryAffinity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const related = CATEGORY_GROUPS.some((group) => group.includes(a) && group.includes(b));
  return related ? 0.6 : 0;
}

function posterId(incident) {
  return incident?.poster?._id || incident?.poster;
}

function samePoster(a, b) {
  const aPoster = posterId(a);
  const bPoster = posterId(b);
  if (!aPoster || !bPoster) return false;
  return aPoster.toString() === bPoster.toString();
}

function hoursBetween(a, b) {
  const aTime = new Date(a?.createdAt || Date.now()).getTime();
  const bTime = new Date(b?.createdAt || Date.now()).getTime();
  return Math.abs(aTime - bTime) / (1000 * 60 * 60);
}

function severityRank(severity) {
  return SEVERITY_RANK[severity] ?? 0;
}

export function extractContradictionFeatures(incident, candidate) {
  const distance = distanceMeters(incident, candidate);
  const ageGapHours = hoursBetween(incident, candidate);
  const incidentClaim = claimSignals(incident);
  const candidateClaim = claimSignals(candidate);
  const textA = incidentText(incident);
  const textB = incidentText(candidate);
  const textSimilarity = textA && textB ? stringSimilarity.compareTwoStrings(textA, textB) : 0;
  const severityGap = Math.abs(severityRank(incident.severity) - severityRank(candidate.severity)) / 3;
  const extremeSeverityOpposition = (
    (severityRank(incident.severity) >= 2 && severityRank(candidate.severity) <= 1)
    || (severityRank(candidate.severity) >= 2 && severityRank(incident.severity) <= 1)
  );
  const opposingText = (
    (incidentClaim.problem && candidateClaim.clear)
    || (incidentClaim.clear && candidateClaim.problem)
  );
  const bothProblem = incidentClaim.problem && candidateClaim.problem && !opposingText;
  const duplicateLike = textSimilarity > 0.62 && !opposingText;

  return {
    bias: 1,
    differentPoster: samePoster(incident, candidate) ? 0 : 1,
    samePoster: samePoster(incident, candidate) ? 1 : 0,
    sameCategory: incident.category === candidate.category ? 1 : 0,
    categoryAffinity: categoryAffinity(incident.category, candidate.category),
    samePincode: incident.pincode && candidate.pincode && incident.pincode === candidate.pincode ? 1 : 0,
    locationProximity: Math.max(0, 1 - (distance / DETECTION_RADIUS_METERS)),
    recencyOverlap: Math.max(0, 1 - (ageGapHours / DETECTION_WINDOW_HOURS)),
    severityGap,
    extremeSeverityOpposition: extremeSeverityOpposition ? 1 : 0,
    opposingText: opposingText ? 1 : 0,
    textSimilarity,
    duplicateLike: duplicateLike ? 1 : 0,
    bothProblem: bothProblem ? 1 : 0,
  };
}

function hasMeaningfulOpposition(features) {
  if (features.opposingText > 0) return true;
  if (features.extremeSeverityOpposition > 0 && features.severityGap >= 0.9) return true;
  return false;
}

export async function scoreContradictionPair(incident, candidate) {
  const model = await ContradictionModel.getActive();
  const features = extractContradictionFeatures(incident, candidate);
  const score = model.score(features);

  return {
    ...score,
    features,
    threshold: model.threshold,
  };
}

export async function findBestContradiction(IncidentModel, incident) {
  const since = new Date(Date.now() - DETECTION_WINDOW_HOURS * 60 * 60 * 1000);

  const nearby = await IncidentModel.find({
    _id: { $ne: incident._id },
    status: { $in: ['reported', 'under_review'] },
    createdAt: { $gte: since },
    isHidden: false,
    isArchived: false,
    hasContradiction: { $ne: true },
    location: {
      $near: {
        $geometry: incident.location,
        $maxDistance: DETECTION_RADIUS_METERS,
      },
    },
  }).limit(15);

  let best = null;

  for (const candidate of nearby) {
    const scored = await scoreContradictionPair(incident, candidate);
    if (!hasMeaningfulOpposition(scored.features)) continue;
    if (scored.features.samePoster) continue;

    if (!best || scored.probability > best.probability) {
      best = { candidate, ...scored };
    }
  }

  if (!best || best.probability < best.threshold) return null;

  best.candidate.$locals.contradictionConfidence = best.probability;
  best.candidate.$locals.contradictionFeatures = best.features;
  return best.candidate;
}

export async function queueContradictionTrainingSignal(incident, candidate, options = {}) {
  if (!incident || !candidate) return null;

  const features = extractContradictionFeatures(incident, candidate);

  return ContradictionTrainingSignal.create({
    incident: incident._id,
    candidate: candidate._id,
    user: options.userId || null,
    label: options.label ?? 1,
    features,
    source: 'contradiction_vote',
    selectedSide: options.side,
    sampleWeight: options.sampleWeight || 1,
  });
}

export function calculateIncidentCredibility(incident, poster) {
  const posterKarma = Math.max(1, poster?.karma?.points || 10);
  const truthScore = Math.max(
    0.1,
    1 + (incident.weightedConfirms || 0) - (incident.weightedDisputes || 0)
      + ((incident.verifiedByPresent || 0) * 2)
  );

  return Math.round(posterKarma * truthScore * 100) / 100;
}
