# NagarSetu Architecture

Post-completion architecture after the tenant, department, jurisdiction, routing, and workflow refactor.

## Runtime Shape

```text
Citizen / NGO / Authority / Admin
        |
        v
Frontend React app
        |
        |  X-Tenant-ID header or subdomain tenant resolution
        v
Express API
        |
        |-- tenant middleware
        |-- auth and active group context
        |-- governance routing service
        |-- workflow and jurisdiction enforcement
        |-- Socket.IO updates
        |-- non-blocking ML shadow call
        |
        v
MongoDB
```

MongoDB remains the active source of truth so the existing app keeps working. The schema now carries tenant, department, boundary, and routing metadata, which gives a clean future migration path to PostgreSQL without making local/dev startup depend on a second database.

## Tenant Model

Tenant resolution happens in `backend/middleware/tenant.js`.

Resolution order:

1. `X-Tenant-ID` or `X-Tenant` header.
2. `?tenant=` query parameter.
3. First subdomain, such as `kolkata.nagarsetu.in`.
4. `DEFAULT_TENANT_ID`, currently `nagarsetu-demo`.

Old data without `tenantId` is still readable through fallback filters. New records are written with `tenantId`.

## Governance Configuration

Core governance rules live in `backend/config/governance.js`.

It defines:

- categories
- departments
- category to department mapping
- police-visible emergency categories
- authority levels
- default boundaries
- severity floors
- SLA hours

Current department routing examples:

- `infrastructure` -> `roads`
- `environment` -> `sanitation`
- `crime_safety` -> `police`
- `corruption` -> `anti_corruption`
- `fire_hazard` -> `fire`
- `disaster` -> `disaster_management` with support departments

Police does not receive ordinary civic categories such as garbage or potholes unless the category is in its safety/emergency scope.

## Authorization And Jurisdiction

Authorization is role plus scope:

- Citizen: own posts, public feed, votes, comments.
- NGO: category scopes and operating area, less strict than authority.
- Authority: department, category, and jurisdiction all apply.
- Police: only police-responsible categories in its area.
- Anti-corruption: corruption cases are isolated from ordinary departments.
- Admin: tenant-wide setup and emergency correction.

The enforcement entry points are in `backend/services/routingService.js`:

- `buildIncidentScopeFilter`
- `canOperateOnIncident`
- `canViewSensitiveIncident`

These are used by incident feed/map, workflow queue/actions, contact requests, dashboards, and sensitive media decisions.

## Incident Creation Flow

`POST /api/incidents` now does the following:

1. Authenticates the user.
2. Resolves tenant.
3. Validates category, severity, and location.
4. Applies severity floor.
5. Resolves boundary codes from pincode, ward, and area.
6. Routes category to primary and support departments.
7. Computes SLA timestamps.
8. Saves Mongo incident.
9. Updates poster activity.
10. Runs contradiction/duplicate checks safely.
11. Emits Socket.IO updates.
12. Starts ML shadow analysis without blocking incident creation.

If ML is unavailable or slow, the incident still succeeds.

## Workflow Flow

Workflow actions now load incidents through tenant-scoped filters and call jurisdiction checks before mutation.

Supported actions remain:

- review
- dispatch
- field report
- escalate
- accept
- reassign
- resolve
- close
- mark not urgent
- timeline

The worklist uses the same scope builder as the dashboard, so users see the same operational reality across pages.

## Admin Flow

New admin routes exist at `/api/admin`.

Current routes:

- `GET /api/admin/access-requests`
- `POST /api/admin/access-requests/:id/approve`
- `POST /api/admin/access-requests/:id/reject`
- `PATCH /api/admin/users/:id/scope`

Approving an access request creates or updates a scoped NGO/authority user and can create a verified group for that organization.

## Frontend Integration

The frontend now sends tenant context using `X-Tenant-ID`.

Current dev fallback:

```text
VITE_TENANT_ID=nagarsetu-demo
```

The frontend reads tenant config from:

```text
GET /api/config/tenant
GET /api/config/boundaries
```

Used by:

- create post category grid
- worklist category filter
- request-access department and authority-level fields

## Fault Tolerance

Current fault-tolerance behavior:

- MongoDB connection falls back to `mongodb-memory-server` for local development.
- Tenant resolution falls back to the default tenant.
- Unknown old records without `tenantId` remain visible in the default-compatible scope.
- ML service is non-blocking and times out through `ML_TIMEOUT_MS`.
- SLA checker runs on interval and logs failures without crashing the API.
- Duplicate and contradiction checks are wrapped as non-critical post-save work.

## Deployment Placeholders To Fill

Fill these before a real deployment:

```env
MONGODB_URI=<production MongoDB connection string>
JWT_SECRET=<long random secret>
JWT_REFRESH_SECRET=<different long random secret>
CORS_ORIGIN=<frontend origins, comma-separated>
DEFAULT_TENANT_ID=<primary tenant slug>
DEFAULT_TENANT_NAME=<primary civic body name>
DEFAULT_TENANT_COUNTRY=IN
DEFAULT_TENANT_TIMEZONE=Asia/Kolkata
ML_SERVICE_URL=<FastAPI ML service URL, optional>
ML_TIMEOUT_MS=3000
VITE_API_URL=<backend API URL ending in /api>
VITE_UPLOAD_URL=<backend origin for uploads>
VITE_TENANT_ID=<tenant slug for local development>
```

Operational data to fill:

- real tenant slugs and subdomains
- real departments per tenant
- boundary hierarchy and pincode to ward mappings
- authority levels and escalation chain
- category scopes for each NGO
- department scopes for each authority
- production SMS/OTP gateway
- production ML service URL and API keys if ML stage 2 is enabled
- backup and monitoring provider

## PostgreSQL Migration Seam

PostgreSQL is still recommended for tenant, identity, boundary, authority assignment, workflow, SLA, and audit tables. This pass intentionally keeps those concepts in Mongo fields and central services first, so behavior is correct before storage is split.

Suggested future split:

- MongoDB: incidents, comments, votes, media metadata, contradiction state.
- PostgreSQL: tenants, users, authority assignments, boundary hierarchy, workflow history, SLA policy, access requests, audit log.

Do the PostgreSQL move only after production tenant rules are stable.
