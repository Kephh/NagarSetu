import {
  CATEGORY_BY_CODE,
  CATEGORY_DEPARTMENT,
  DEFAULT_SLA_HOURS,
  DEFAULT_TENANT_ID,
  POLICE_CATEGORIES,
  SEVERITY_ORDER,
} from '../config/governance.js';

const ACTIVE_STATUSES = ['reported', 'under_review', 'dispatched', 'escalated', 'in_progress'];

function asArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  return [value].filter(Boolean);
}

function normalizePincode(pincode) {
  if (!pincode) return null;
  const cleaned = String(pincode).trim();
  return /^\d{6}$/.test(cleaned) ? cleaned : null;
}

function normalizeAreaName(areaName) {
  if (!areaName) return null;
  return String(areaName).trim().replace(/\s+/g, ' ').substring(0, 120);
}

function slugify(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 80);
}

export function applySeverityFloor(category, severity) {
  const rule = CATEGORY_BY_CODE[category];
  const requested = severity || 'medium';
  const floor = rule?.minSeverity || 'low';
  return SEVERITY_ORDER[requested] < SEVERITY_ORDER[floor] ? floor : requested;
}

export function getCategoryDepartments(category) {
  const rule = CATEGORY_BY_CODE[category] || CATEGORY_BY_CODE.other;
  return [...new Set([rule.department, ...asArray(rule.supportDepartments)])];
}

export function computeSla(severity, tenant = {}) {
  const effectiveSeverity = severity || 'medium';
  const configured = tenant.slaHours?.[effectiveSeverity] || DEFAULT_SLA_HOURS[effectiveSeverity] || DEFAULT_SLA_HOURS.medium;
  const now = Date.now();
  return {
    acknowledgeDue: new Date(now + configured.acknowledge * 60 * 60 * 1000),
    resolveDue: new Date(now + configured.resolve * 60 * 60 * 1000),
    breached: false,
    breachCount: 0,
  };
}

export function resolveBoundaryCodes({ pincode, areaName, ward } = {}) {
  const codes = [];
  const cleanPincode = normalizePincode(pincode);
  const cleanArea = normalizeAreaName(areaName);

  if (cleanPincode) codes.push(`pincode:${cleanPincode}`);
  if (ward) codes.push(`ward:${slugify(ward)}`);
  if (cleanArea) codes.push(`area:${slugify(cleanArea)}`);
  return [...new Set(codes)];
}

export function resolveIncidentRouting(input = {}, tenant = {}) {
  const category = input.category || 'other';
  const rule = CATEGORY_BY_CODE[category] || CATEGORY_BY_CODE.other;
  const effectiveSeverity = applySeverityFloor(category, input.severity || 'medium');
  const supportDepartments = asArray(rule.supportDepartments);
  const targetDepartments = [...new Set([rule.department, ...supportDepartments])];
  const boundaryCodes = resolveBoundaryCodes(input);
  const policeVisible = supportDepartments.includes('police') || rule.department === 'police';

  return {
    tenantId: tenant.id || DEFAULT_TENANT_ID,
    department: rule.department,
    targetDepartments,
    visibilityDepartments: targetDepartments,
    effectiveSeverity,
    boundaryCodes,
    isRestricted: Boolean(rule.restricted),
    routing: {
      primaryDepartment: rule.department,
      supportDepartments,
      routeReason: rule.restricted
        ? 'restricted_category'
        : policeVisible
          ? 'department_plus_emergency_visibility'
          : 'category_department_match',
      routedAt: new Date(),
      confidence: 1,
    },
    sla: computeSla(effectiveSeverity, tenant),
  };
}

export function getUserScope(user) {
  if (!user) {
    return {
      role: 'public',
      departments: [],
      categories: [],
      pincodes: [],
      areaNames: [],
      boundaryCodes: [],
      authorityLevel: 0,
    };
  }

  const organization = user.organization || {};
  const jurisdiction = user.jurisdiction || {};
  const department = organization.department || jurisdiction.department || null;
  const categoryScopes = [
    ...asArray(user.categoryScopes),
    ...asArray(organization.skillTags),
    ...asArray(organization.categoryScopes),
    ...asArray(jurisdiction.categoryScopes),
  ];

  const departments = [
    department,
    ...asArray(user.departmentScopes),
    ...asArray(organization.departmentScopes),
    ...asArray(jurisdiction.departmentScopes),
  ].filter(Boolean);

  const pincodes = [
    ...asArray(organization.operatingArea?.pincodes),
    ...asArray(jurisdiction.pincodes),
    user.location?.homePincode,
  ].filter(Boolean);

  const areaNames = [
    ...asArray(organization.operatingArea?.areaNames),
    ...asArray(jurisdiction.areaNames),
    user.location?.homeArea,
  ].filter(Boolean);

  const boundaryCodes = [
    ...asArray(user.boundaryCodes),
    ...asArray(jurisdiction.boundaryCodes),
    ...pincodes.map((pincode) => `pincode:${pincode}`),
    ...areaNames.map((areaName) => `area:${slugify(areaName)}`),
  ];

  return {
    role: user.role,
    departments: [...new Set(departments)],
    categories: [...new Set(categoryScopes)],
    pincodes: [...new Set(pincodes)],
    areaNames: [...new Set(areaNames)],
    boundaryCodes: [...new Set(boundaryCodes)],
    authorityLevel: user.authorityLevel || organization.authorityLevel || jurisdiction.authorityLevel || 1,
  };
}

export function categoriesForDepartments(departments = []) {
  const departmentSet = new Set(departments);
  return Object.entries(CATEGORY_DEPARTMENT)
    .filter(([, department]) => departmentSet.has(department))
    .map(([category]) => category);
}

export function buildIncidentScopeFilter(user, req, options = {}) {
  const tenantId = req?.tenantId || user?.tenantId || DEFAULT_TENANT_ID;
  const filter = {
    $and: [
      {
        $or: [
          { tenantId },
          { tenantId: { $exists: false } },
          { tenantId: null },
        ],
      },
    ],
  };

  if (!options.includeHidden) {
    filter.isHidden = false;
    filter.isArchived = false;
  }

  if (options.activeOnly !== false) {
    filter.status = { $in: ACTIVE_STATUSES };
  }

  if (!user || user.role === 'citizen') return filter;
  if (user.role === 'admin') return filter;

  const scope = getUserScope(user);
  const andFilters = filter.$and;

  if (scope.role === 'authority') {
    const departments = scope.departments.length ? scope.departments : ['general'];
    const departmentCategories = categoriesForDepartments(departments);
    const categorySet = new Set([...departmentCategories, ...scope.categories]);

    if (departments.includes('police')) {
      POLICE_CATEGORIES.forEach((category) => categorySet.add(category));
    }

    if (!departments.includes('anti_corruption')) {
      andFilters.push({ category: { $ne: 'corruption' } });
    }

    if (categorySet.size > 0) {
      andFilters.push({ category: { $in: [...categorySet] } });
    }

    const departmentOr = [
      { department: { $in: departments } },
      { targetDepartments: { $in: departments } },
      { visibilityDepartments: { $in: departments } },
      { category: { $in: departmentCategories } },
    ];
    andFilters.push({ $or: departmentOr });
  }

  if (scope.role === 'ngo') {
    const categories = scope.categories.length
      ? scope.categories
      : categoriesForDepartments(scope.departments);

    if (categories.length) {
      andFilters.push({ category: { $in: categories } });
    }
    if (!scope.departments.includes('anti_corruption')) {
      andFilters.push({ category: { $ne: 'corruption' } });
    }
  }

  const boundaryOr = [];
  if (scope.pincodes.length) boundaryOr.push({ pincode: { $in: scope.pincodes } });
  if (scope.areaNames.length) {
    boundaryOr.push({ areaName: { $in: scope.areaNames } });
    boundaryOr.push({ areaName: { $regex: scope.areaNames.map((area) => escapeRegex(area)).join('|'), $options: 'i' } });
  }
  if (scope.boundaryCodes.length) boundaryOr.push({ boundaryCodes: { $in: scope.boundaryCodes } });

  if (boundaryOr.length && !scope.departments.includes('anti_corruption')) {
    andFilters.push({ $or: boundaryOr });
  }

  return filter;
}

export function canOperateOnIncident(user, incident) {
  if (!user || !incident) return false;
  if (user.role === 'admin') return true;

  const scope = getUserScope(user);
  if (user.role === 'citizen') return getId(incident.poster) === getId(user._id);

  if (incident.category === 'corruption' && !scope.departments.includes('anti_corruption')) {
    return false;
  }

  if (user.role === 'authority') {
    const departments = scope.departments.length ? scope.departments : [];
    const canDepartment =
      departments.includes(incident.department) ||
      departments.includes(CATEGORY_DEPARTMENT[incident.category]) ||
      departments.some((department) => asArray(incident.targetDepartments).includes(department)) ||
      departments.some((department) => asArray(incident.visibilityDepartments).includes(department));

    const categoryAllowed =
      scope.categories.length === 0 ||
      scope.categories.includes(incident.category) ||
      (departments.includes('police') && POLICE_CATEGORIES.includes(incident.category));

    return canDepartment && categoryAllowed && hasBoundaryOverlap(scope, incident);
  }

  if (user.role === 'ngo') {
    const categories = scope.categories.length ? scope.categories : categoriesForDepartments(scope.departments);
    const categoryAllowed = categories.length === 0 || categories.includes(incident.category);
    return categoryAllowed && hasBoundaryOverlap(scope, incident);
  }

  return false;
}

export function canViewSensitiveIncident(user, incident) {
  if (!incident?.isSensitive) return true;
  if (!user) return false;
  if (getId(incident.poster) === getId(user._id)) return true;
  return canOperateOnIncident(user, incident);
}

function hasBoundaryOverlap(scope, incident) {
  if (scope.departments.includes('anti_corruption')) return true;
  const incidentBoundaries = asArray(incident.boundaryCodes);
  if (!scope.pincodes.length && !scope.areaNames.length && !scope.boundaryCodes.length) return true;
  if (scope.pincodes.includes(incident.pincode)) return true;
  if (scope.areaNames.some((area) => String(incident.areaName || '').toLowerCase().includes(String(area).toLowerCase()))) {
    return true;
  }
  return scope.boundaryCodes.some((code) => incidentBoundaries.includes(code));
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getId(value) {
  if (!value) return '';
  return String(value._id || value);
}
