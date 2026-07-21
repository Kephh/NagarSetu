export const CATEGORIES = [
  { value: 'infrastructure', label: 'Infrastructure', icon: '🚧' },
  { value: 'disaster', label: 'Disaster', icon: '🌊' },
  { value: 'corruption', label: 'Corruption', icon: '🏛️' },
  { value: 'environment', label: 'Environment', icon: '🌿' },
  { value: 'health_food', label: 'Health & Food', icon: '🍽️' },
  { value: 'child_safety', label: 'Child Safety', icon: '👶' },
  { value: 'women_safety', label: 'Women Safety', icon: '👩' },
  { value: 'crime_safety', label: 'Crime & Safety', icon: '⚠️' },
  { value: 'consumer_fraud', label: 'Consumer Fraud', icon: '🛒' },
  { value: 'medical_emergency', label: 'Medical Emergency', icon: '🏥' },
  { value: 'fire_hazard', label: 'Fire Hazard', icon: '🔥' },
  { value: 'other', label: 'Other', icon: '❓' },
];

export const SEVERITY_COLORS = {
  critical: 'var(--severity-critical)',
  high: 'var(--severity-high)',
  medium: 'var(--severity-medium)',
  low: 'var(--severity-low)',
};

export const SEVERITY_LABELS = {
  critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low',
};

export const STATUS_LABELS = {
  reported: 'Reported', under_review: 'Under Review', dispatched: 'Dispatched',
  escalated: 'Escalated', in_progress: 'In Progress', resolved: 'Resolved',
  verified: 'Verified', closed: 'Closed',
};

export const KARMA_TIERS = {
  new_user: { label: 'New User', color: '#8899AA', range: '0–100' },
  active: { label: 'Active', color: '#3B82F6', range: '101–250' },
  trusted: { label: 'Trusted', color: '#22C55E', range: '251–500' },
  ward_champion: { label: 'Ward Champion', color: '#A855F7', range: '501–750' },
  civic_guardian: { label: 'Civic Guardian', color: '#F59E0B', range: '751–1000' },
};

export function getCategoryIcon(category) {
  return CATEGORIES.find(c => c.value === category)?.icon || '❓';
}

export function getCategoryLabel(category) {
  return CATEGORIES.find(c => c.value === category)?.label || category;
}

export function timeAgo(date) {
  const s = Math.floor((Date.now() - new Date(date)) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function shareToWhatsApp(incident) {
  const sev = SEVERITY_LABELS[incident.effectiveSeverity || incident.severity] || '';
  const cat = getCategoryLabel(incident.category);
  const text = `🚨 ${sev} ${cat} Alert\n📍 ${incident.areaName}\n\n${incident.title}\n\n✅ ${incident.confirmCount || 0} confirms | ❌ ${incident.disputeCount || 0} disputes\n\nView on nagarsathi: ${window.location.origin}/incident/${incident._id}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
}
