export const DEFAULT_TENANT_ID = process.env.DEFAULT_TENANT_ID || 'nagarsetu-demo';

export const SEVERITY_ORDER = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export const DEPARTMENTS = [
  {
    code: 'roads',
    name: 'Roads and Public Works',
    authorityOnly: true,
    description: 'Roads, bridges, drains, streetlights, and civic infrastructure.',
  },
  {
    code: 'sanitation',
    name: 'Sanitation and Environment',
    authorityOnly: false,
    description: 'Waste, air, water, illegal dumping, and local environmental hazards.',
  },
  {
    code: 'health',
    name: 'Public Health and Food Safety',
    authorityOnly: false,
    description: 'Food safety, public health, disease risk, and medical escalation.',
  },
  {
    code: 'police',
    name: 'Police',
    authorityOnly: true,
    description: 'Crime, immediate safety threats, missing persons, and public order.',
  },
  {
    code: 'child_welfare',
    name: 'Child Welfare',
    authorityOnly: true,
    description: 'Child safety, child labour, missing children, and welfare response.',
  },
  {
    code: 'women_welfare',
    name: 'Women Welfare',
    authorityOnly: true,
    description: 'Women safety and welfare cases alongside police where needed.',
  },
  {
    code: 'fire',
    name: 'Fire and Emergency',
    authorityOnly: true,
    description: 'Fire hazards, rescue, and immediate emergency response.',
  },
  {
    code: 'disaster_management',
    name: 'Disaster Management',
    authorityOnly: true,
    description: 'Flooding, storms, civic disasters, and coordinated emergency operations.',
  },
  {
    code: 'consumer_affairs',
    name: 'Consumer Affairs',
    authorityOnly: false,
    description: 'Fraud, illegal trade practices, and consumer protection.',
  },
  {
    code: 'anti_corruption',
    name: 'Anti-Corruption and Vigilance',
    authorityOnly: true,
    description: 'Corruption reports. Kept out of ordinary local worklists.',
  },
  {
    code: 'general',
    name: 'General Administration',
    authorityOnly: true,
    description: 'Fallback civic routing when a category has no precise department.',
  },
];

export const CATEGORIES = [
  { code: 'infrastructure', name: 'Infrastructure', department: 'roads', minSeverity: 'low' },
  { code: 'disaster', name: 'Disaster', department: 'disaster_management', minSeverity: 'high', supportDepartments: ['police', 'fire', 'health'] },
  { code: 'corruption', name: 'Corruption', department: 'anti_corruption', minSeverity: 'high', restricted: true },
  { code: 'environment', name: 'Environment', department: 'sanitation', minSeverity: 'low' },
  { code: 'health_food', name: 'Health and Food', department: 'health', minSeverity: 'medium' },
  { code: 'child_safety', name: 'Child Safety', department: 'child_welfare', minSeverity: 'high', supportDepartments: ['police'] },
  { code: 'women_safety', name: 'Women Safety', department: 'police', minSeverity: 'high', supportDepartments: ['women_welfare'] },
  { code: 'crime_safety', name: 'Crime and Safety', department: 'police', minSeverity: 'high' },
  { code: 'consumer_fraud', name: 'Consumer Fraud', department: 'consumer_affairs', minSeverity: 'medium' },
  { code: 'medical_emergency', name: 'Medical Emergency', department: 'health', minSeverity: 'critical', supportDepartments: ['police'] },
  { code: 'fire_hazard', name: 'Fire Hazard', department: 'fire', minSeverity: 'critical', supportDepartments: ['police'] },
  { code: 'other', name: 'Other', department: 'general', minSeverity: 'low' },
];

export const CATEGORY_BY_CODE = Object.fromEntries(CATEGORIES.map((category) => [category.code, category]));

export const DEPARTMENT_BY_CODE = Object.fromEntries(DEPARTMENTS.map((department) => [department.code, department]));

export const CATEGORY_DEPARTMENT = Object.fromEntries(
  CATEGORIES.map((category) => [category.code, category.department])
);

export const POLICE_CATEGORIES = [
  'crime_safety',
  'women_safety',
  'child_safety',
  'disaster',
  'medical_emergency',
  'fire_hazard',
];

export const AUTHORITY_LEVELS = [
  { level: 1, code: 'ward', name: 'Ward / Local Unit', boundaryTypes: ['ward', 'pincode', 'area'] },
  { level: 2, code: 'zone', name: 'Zone / Subdivision', boundaryTypes: ['zone', 'ward', 'pincode', 'area'] },
  { level: 3, code: 'city', name: 'City / District', boundaryTypes: ['city', 'zone', 'ward', 'pincode', 'area'] },
  { level: 4, code: 'state', name: 'State / Province', boundaryTypes: ['state', 'city', 'zone', 'ward', 'pincode', 'area'] },
  { level: 5, code: 'platform', name: 'Platform Administrator', boundaryTypes: ['tenant'] },
];

export const DEFAULT_SLA_HOURS = {
  low: { acknowledge: 168, resolve: 720 },
  medium: { acknowledge: 72, resolve: 168 },
  high: { acknowledge: 24, resolve: 72 },
  critical: { acknowledge: 2, resolve: 24 },
};

export const DEFAULT_BOUNDARIES = [
  { code: 'pune', type: 'city', name: 'Pune', parentCode: null },
  { code: '411001', type: 'pincode', name: 'Pune Station Area', parentCode: 'pune' },
  { code: '411005', type: 'pincode', name: 'Shivajinagar / FC Road', parentCode: 'pune' },
  { code: '411038', type: 'pincode', name: 'Kothrud', parentCode: 'pune' },
  { code: '411045', type: 'pincode', name: 'Baner', parentCode: 'pune' },
];

export const DEFAULT_TENANT = {
  id: DEFAULT_TENANT_ID,
  slug: DEFAULT_TENANT_ID,
  name: process.env.DEFAULT_TENANT_NAME || 'NagarSetu Demo Civic Body',
  country: process.env.DEFAULT_TENANT_COUNTRY || 'IN',
  timezone: process.env.DEFAULT_TENANT_TIMEZONE || 'Asia/Kolkata',
  categories: CATEGORIES,
  departments: DEPARTMENTS,
  authorityLevels: AUTHORITY_LEVELS,
  boundaries: DEFAULT_BOUNDARIES,
  slaHours: DEFAULT_SLA_HOURS,
};

export function getTenantConfig(tenantId = DEFAULT_TENANT_ID) {
  return {
    ...DEFAULT_TENANT,
    id: tenantId || DEFAULT_TENANT_ID,
    slug: tenantId || DEFAULT_TENANT_ID,
  };
}
