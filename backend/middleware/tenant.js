import { DEFAULT_TENANT_ID, getTenantConfig } from '../config/governance.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function cleanTenantSlug(value) {
  if (!value || typeof value !== 'string') return null;
  const slug = value.trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)) return null;
  return slug;
}

function tenantFromHost(host = '') {
  const hostname = host.split(':')[0].toLowerCase();
  if (!hostname || LOCAL_HOSTS.has(hostname)) return null;

  const parts = hostname.split('.');
  if (parts.length < 3) return null;

  const [subdomain] = parts;
  if (['www', 'api', 'admin'].includes(subdomain)) return null;
  return cleanTenantSlug(subdomain);
}

export function resolveTenant(req, res, next) {
  const headerTenant = cleanTenantSlug(req.headers['x-tenant-id'] || req.headers['x-tenant']);
  const queryTenant = cleanTenantSlug(req.query?.tenant);
  const hostTenant = tenantFromHost(req.headers.host);
  const tenantId = headerTenant || queryTenant || hostTenant || DEFAULT_TENANT_ID;

  req.tenantId = tenantId;
  req.tenant = getTenantConfig(tenantId);
  res.locals.tenantId = tenantId;
  next();
}

export function tenantFilter(req) {
  return {
    $or: [
      { tenantId: req.tenantId },
      { tenantId: { $exists: false } },
      { tenantId: null },
    ],
  };
}
