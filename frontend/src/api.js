const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const UPLOAD_URL = import.meta.env.VITE_UPLOAD_URL || 'http://localhost:5000';

function getToken() {
  return localStorage.getItem('nagarsathi_token');
}

async function request(endpoint, options = {}) {
  const token = getToken();
  const headers = { ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API}${endpoint}`, { ...options, headers, credentials: 'include' });
  const data = await res.json();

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
    const res = await fetch(`${API}/auth/refresh`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' } });
    if (!res.ok) { localStorage.removeItem('nagarsathi_token'); return false; }
    const data = await res.json();
    localStorage.setItem('nagarsathi_token', data.accessToken);
    return true;
  } catch { localStorage.removeItem('nagarsathi_token'); return false; }
}

export const api = {
  // Auth
  sendOtp: (phone) => request('/auth/send-otp', { method: 'POST', body: JSON.stringify({ phone }) }),
  verifyOtp: (phone, otp) => request('/auth/verify-otp', { method: 'POST', body: JSON.stringify({ phone, otp }) }),
  getMe: () => request('/auth/me'),
  updateProfile: (data) => request('/auth/profile', { method: 'PUT', body: JSON.stringify(data) }),
  adminLogin: (data) => request('/auth/admin-login', { method: 'POST', body: JSON.stringify(data) }),
  requestAccess: (data) => request('/auth/request-access', { method: 'POST', body: JSON.stringify(data) }),
  lookupAccessRequestStatus: ({ requestId, phone }) => {
    const params = new URLSearchParams();
    if (requestId) params.set('requestId', requestId);
    if (phone) params.set('phone', phone);
    return request(`/auth/request-access/status?${params.toString()}`);
  },
  getAccessRequests: ({ status = 'pending', page = 1, limit = 25, q = '' } = {}) => {
    const params = new URLSearchParams({ status, page: String(page), limit: String(limit) });
    if (q) params.set('q', q);
    return request(`/auth/access-requests?${params.toString()}`);
  },
  approveAccessRequest: (id, data = {}) => request(`/auth/access-requests/${id}/approve`, {
    method: 'POST', body: JSON.stringify(data),
  }),
  rejectAccessRequest: (id, data = {}) => request(`/auth/access-requests/${id}/reject`, {
    method: 'POST', body: JSON.stringify(data),
  }),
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
  updateProfile: (data) => request('/auth/profile', { method: 'PUT', body: JSON.stringify(data) }),
  getMyPosts: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/users/my-posts${query ? `?${query}` : ''}`);
  },

  // Groups
  getMyGroups: () => request('/groups/my-groups'),
  createGroup: (data) => request('/groups', { method: 'POST', body: JSON.stringify(data) }),
  joinGroup: (id) => request(`/groups/${id}/join`, { method: 'POST' }),
  switchContext: (groupId) => request('/groups/switch', { method: 'POST', body: JSON.stringify({ groupId }) }),
  updateMemberRole: (groupId, userId, role) => request(`/groups/${groupId}/members/${userId}`, {
    method: 'PATCH', body: JSON.stringify({ role })
  }),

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
};

export function setToken(token) { localStorage.setItem('nagarsathi_token', token); }
export function clearToken() { localStorage.removeItem('nagarsathi_token'); localStorage.removeItem('nagarsathi_user'); }
export function getUser() { try { return JSON.parse(localStorage.getItem('nagarsathi_user')); } catch { return null; } }
export function setUser(user) { localStorage.setItem('nagarsathi_user', JSON.stringify(user)); }
export default api;
