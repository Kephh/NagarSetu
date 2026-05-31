const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const UPLOAD_URL = import.meta.env.VITE_UPLOAD_URL || 'http://localhost:5000';

function getToken() {
  return localStorage.getItem('nagarsetu_token');
}

export function getTenantId() {
  if (import.meta.env.VITE_TENANT_ID) return import.meta.env.VITE_TENANT_ID;
  const host = window.location.hostname;
  if (!host || host === 'localhost' || host === '127.0.0.1') return 'nagarsetu-demo';
  const parts = host.split('.');
  if (parts.length >= 3 && !['www', 'api', 'admin'].includes(parts[0])) return parts[0];
  return 'nagarsetu-demo';
}

async function request(endpoint, options = {}) {
  const token = getToken();
  const headers = { 'X-Tenant-ID': getTenantId(), ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API}${endpoint}`, { ...options, headers, credentials: 'include' });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    // Try refresh if 401
    if (res.status === 401 && endpoint !== '/auth/refresh') {
      const refreshed = await refreshToken();
      if (refreshed) return request(endpoint, options);
    }
    throw new Error(data.error?.message || 'Request failed');
  }
  return data;
}

async function refreshToken() {
  try {
    const res = await fetch(`${API}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': getTenantId() },
    });
    if (!res.ok) { localStorage.removeItem('nagarsetu_token'); return false; }
    const data = await res.json();
    localStorage.setItem('nagarsetu_token', data.accessToken);
    return true;
  } catch { localStorage.removeItem('nagarsetu_token'); return false; }
}

export const api = {
  // Auth
  sendOtp: (phone) => request('/auth/send-otp', { method: 'POST', body: JSON.stringify({ phone }) }),
  verifyOtp: (phone, otp) => request('/auth/verify-otp', { method: 'POST', body: JSON.stringify({ phone, otp }) }),
  getMe: () => request('/auth/me'),
  getTenantConfig: () => request('/config/tenant'),
  getBoundaries: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/config/boundaries${q ? `?${q}` : ''}`);
  },
  updateProfile: (data) => request('/auth/profile', { method: 'PUT', body: JSON.stringify(data) }),
  adminLogin: (data) => request('/auth/admin-login', { method: 'POST', body: JSON.stringify(data) }),
  requestAccess: (data) => request('/auth/request-access', { method: 'POST', body: JSON.stringify(data) }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  // Incidents
  getFeed: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/incidents?${q}`);
  },
  getMapPins: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/incidents/map?${q}`);
  },
  getIncident: (id) => request(`/incidents/${id}`),
  createIncident: (formData) => request('/incidents', { method: 'POST', body: formData }),
  followIncident: (id) => request(`/incidents/${id}/follow`, { method: 'POST' }),
  flagIncident: (id, reason) => request(`/incidents/${id}/flag`, { method: 'POST', body: JSON.stringify({ reason }) }),
  getComments: (id, page = 1) => request(`/incidents/${id}/comments?page=${page}`),
  addComment: (id, text) => request(`/incidents/${id}/comments`, { method: 'POST', body: JSON.stringify({ text }) }),

  // Votes
  vote: (incidentId, type, lat, lng, isHereNow = false) => request('/votes', {
    method: 'POST', body: JSON.stringify({ incidentId, type, lat, lng, isHereNow }),
  }),

  // Contradictions
  getContradiction: (incidentId) => request(`/contradictions/${incidentId}`),
  voteContradiction: (incidentId, side, lat, lng, isHereNow = false) => request(`/contradictions/${incidentId}/vote`, {
    method: 'POST', body: JSON.stringify({ side, lat, lng, isHereNow }),
  }),

  // Resolution
  resolveIncident: (id, formData) => request(`/resolution/${id}/resolve`, {
    method: 'POST', body: formData,
  }),
  verifyResolution: (id) => request(`/resolution/${id}/verify`, { method: 'POST' }),

  // Karma
  getKarmaHistory: () => request('/karma/history'),
  getKarmaLeaderboard: (pincode) => request(`/karma/leaderboard${pincode ? `?pincode=${pincode}` : ''}`),
  getKarmaTiers: () => request('/karma/tiers'),

  // Users
  getMyPosts: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/users/my-posts${query ? `?${query}` : ''}`);
  },
  getFollowedIncidents: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/users/followed${query ? `?${query}` : ''}`);
  },

  // Groups
  getMyGroups: () => request('/groups/my-groups'),
  discoverGroups: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/groups/discover?${q}`);
  },
  createGroup: (data) => request('/groups', { method: 'POST', body: JSON.stringify(data) }),
  joinGroup: (id, reason) => request(`/groups/${id}/request-join`, { method: 'POST', body: JSON.stringify({ reason }) }),
  switchContext: (groupId) => request('/groups/switch', { method: 'POST', body: JSON.stringify({ groupId }) }),
  getGroupMembers: (groupId, status = 'active') => request(`/groups/${groupId}/members?status=${status}`),
  updateMemberRole: (groupId, tagId, role) => request(`/groups/${groupId}/members/${tagId}`, {
    method: 'PATCH', body: JSON.stringify({ role })
  }),
  tagUser: (groupId, data) => request(`/groups/${groupId}/tag`, { method: 'POST', body: JSON.stringify(data) }),
  revokeTag: (groupId, tagId, reason) => request(`/groups/${groupId}/revoke/${tagId}`, { method: 'POST', body: JSON.stringify({ reason }) }),
  getTagRequests: () => request('/groups/tag-requests'),
  approveTagRequest: (groupId, tagId, data) => request(`/groups/${groupId}/approve/${tagId}`, { method: 'POST', body: JSON.stringify(data) }),
  rejectTagRequest: (groupId, tagId, reason) => request(`/groups/${groupId}/reject/${tagId}`, { method: 'POST', body: JSON.stringify({ reason }) }),
  getUnverifiedGroups: () => request('/groups/unverified'),
  verifyGroup: (groupId) => request(`/groups/${groupId}/verify`, { method: 'POST' }),
  rejectGroup: (groupId) => request(`/groups/${groupId}/reject-group`, { method: 'POST' }),
  searchUsers: (q) => request(`/users/search?q=${encodeURIComponent(q)}`),

  // Admin Access Requests
  getAccessRequests: (status = 'pending') => request(`/auth/access-requests?status=${status}`),
  updateAccessRequest: (id, data) => request(`/auth/access-requests/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  // Areas
  searchAreas: (q) => request(`/areas/search?q=${encodeURIComponent(q)}`),
  getArea: (name) => request(`/areas/${encodeURIComponent(name)}`),

  // Workflow
  workflowReview: (id) => request(`/workflow/${id}/review`, { method: 'POST' }),
  workflowDispatch: (id, volunteerName) => request(`/workflow/${id}/dispatch`, {
    method: 'POST', body: JSON.stringify({ volunteerName }),
  }),
  workflowFieldReport: (id, note, photoUrl) => request(`/workflow/${id}/field-report`, {
    method: 'POST', body: JSON.stringify({ note, photoUrl }),
  }),
  workflowEscalate: (id, department, note) => request(`/workflow/${id}/escalate`, {
    method: 'POST', body: JSON.stringify({ department, note }),
  }),
  workflowAccept: (id, officerName) => request(`/workflow/${id}/accept`, {
    method: 'POST', body: JSON.stringify({ officerName }),
  }),
  workflowReassign: (id, department, reason) => request(`/workflow/${id}/reassign`, {
    method: 'POST', body: JSON.stringify({ department, reason }),
  }),
  workflowResolve: (id, formData) => request(`/workflow/${id}/resolve`, {
    method: 'POST', body: formData,
  }),
  workflowClose: (id, reason) => request(`/workflow/${id}/close`, {
    method: 'POST', body: JSON.stringify({ reason }),
  }),
  workflowMarkNotUrgent: (id) => request(`/workflow/${id}/mark-not-urgent`, { method: 'POST' }),
  workflowQueue: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/workflow/queue?${q}`);
  },
  getTimeline: (id) => request(`/workflow/${id}/timeline`),

  // Contact
  requestContact: (incidentId, reason) => request(`/contact/${incidentId}/request`, {
    method: 'POST', body: JSON.stringify({ reason }),
  }),
  respondContact: (requestId, action) => request(`/contact/${requestId}/respond`, {
    method: 'POST', body: JSON.stringify({ action }),
  }),
  getMyContactRequests: () => request('/contact/my-requests'),

  // Dashboard
  getDashboardStats: () => request('/dashboard/stats'),

  // Notifications
  getNotifications: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/notifications?${q}`);
  },
  markNotificationRead: (id) => request(`/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => request('/notifications/read-all', { method: 'POST' }),
  getUnreadCount: () => request('/notifications/unread-count'),

  // Tenant Admin
  getAccessRequests: (status = 'pending') => request(`/admin/access-requests?status=${status}`),
  approveAccess: (id, data) => request(`/admin/access-requests/${id}/approve`, { method: 'POST', body: JSON.stringify(data) }),
  rejectAccess: (id, data) => request(`/admin/access-requests/${id}/reject`, { method: 'POST', body: JSON.stringify(data) }),
  updateUserScope: (id, data) => request(`/admin/users/${id}/scope`, { method: 'PATCH', body: JSON.stringify(data) }),
};

export function setToken(token) { localStorage.setItem('nagarsetu_token', token); }
export function clearToken() { localStorage.removeItem('nagarsetu_token'); localStorage.removeItem('nagarsetu_user'); }
export function getUser() { try { return JSON.parse(localStorage.getItem('nagarsetu_user')); } catch { return null; } }
export function setUser(user) { localStorage.setItem('nagarsetu_user', JSON.stringify(user)); }
export default api;
