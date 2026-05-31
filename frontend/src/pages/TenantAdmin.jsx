import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../api';
import { Shield, Users, MapPin, Check, X, ChevronDown, ChevronRight, Settings, ClipboardList } from 'lucide-react';
import './TenantAdmin.css';

export default function TenantAdmin() {
  const { user } = useAuth();
  const { success, error } = useToast();
  const [tab, setTab] = useState('requests');
  const [requests, setRequests] = useState([]);
  const [tenantConfig, setTenantConfig] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [reqData, configData] = await Promise.all([
        api.getAccessRequests('pending'),
        api.getTenantConfig(),
      ]);
      setRequests(reqData.requests || []);
      setTenantConfig(configData);
    } catch (err) {
      error('Failed to load admin data');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (id, formData) => {
    try {
      await api.approveAccess(id, formData);
      success('Access request approved');
      setRequests(prev => prev.filter(r => r._id !== id));
    } catch (err) {
      error(err.message || 'Failed to approve');
    }
  };

  const handleReject = async (id) => {
    try {
      await api.rejectAccess(id, { adminNote: 'Rejected by admin' });
      success('Access request rejected');
      setRequests(prev => prev.filter(r => r._id !== id));
    } catch (err) {
      error(err.message || 'Failed to reject');
    }
  };

  if (loading) return <div className="loading-center"><div className="spinner" /></div>;

  return (
    <div className="tenant-admin">
      <header className="ta-header">
        <div className="ta-header-title">
          <Shield size={24} />
          <h1>Tenant Administration</h1>
        </div>
        <p className="ta-subtitle">{tenantConfig?.tenant?.name || 'NagarSetu'} — System Configuration</p>
      </header>

      <div className="ta-tabs">
        <button className={`ta-tab ${tab === 'requests' ? 'active' : ''}`} onClick={() => setTab('requests')}>
          <ClipboardList size={16} /> Access Requests {requests.length > 0 && <span className="badge">{requests.length}</span>}
        </button>
        <button className={`ta-tab ${tab === 'departments' ? 'active' : ''}`} onClick={() => setTab('departments')}>
          <Users size={16} /> Departments
        </button>
        <button className={`ta-tab ${tab === 'boundaries' ? 'active' : ''}`} onClick={() => setTab('boundaries')}>
          <MapPin size={16} /> Boundaries
        </button>
        <button className={`ta-tab ${tab === 'config' ? 'active' : ''}`} onClick={() => setTab('config')}>
          <Settings size={16} /> Configuration
        </button>
      </div>

      <div className="ta-content">
        {tab === 'requests' && <AccessRequestsPanel requests={requests} onApprove={handleApprove} onReject={handleReject} config={tenantConfig} />}
        {tab === 'departments' && <DepartmentsPanel config={tenantConfig} />}
        {tab === 'boundaries' && <BoundariesPanel config={tenantConfig} />}
        {tab === 'config' && <ConfigPanel config={tenantConfig} />}
      </div>
    </div>
  );
}

function AccessRequestsPanel({ requests, onApprove, onReject, config }) {
  const [expandedId, setExpandedId] = useState(null);
  const [approvalData, setApprovalData] = useState({});

  if (requests.length === 0) {
    return <div className="ta-empty"><Check size={40} /><p>No pending access requests</p></div>;
  }

  return (
    <div className="ta-requests">
      {requests.map(req => (
        <div key={req._id} className="ta-request-card">
          <div className="ta-request-header" onClick={() => setExpandedId(expandedId === req._id ? null : req._id)}>
            <div className="ta-request-info">
              <strong>{req.orgName || req.contactName}</strong>
              <span className={`role-badge ${req.type}`}>{req.type}</span>
              <span className="ta-request-phone">{req.phone}</span>
            </div>
            {expandedId === req._id ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
          </div>

          {expandedId === req._id && (
            <div className="ta-request-body">
              {req.description && <p className="ta-request-desc">{req.description}</p>}
              
              <div className="ta-approval-form">
                <label>Department
                  <select
                    value={approvalData[req._id]?.department || req.department || ''}
                    onChange={e => setApprovalData(prev => ({ ...prev, [req._id]: { ...prev[req._id], department: e.target.value } }))}
                  >
                    <option value="">Select department</option>
                    {config?.departments?.map(d => (
                      <option key={d.code} value={d.code}>{d.name}</option>
                    ))}
                  </select>
                </label>

                <label>Authority Level
                  <select
                    value={approvalData[req._id]?.authorityLevel || '1'}
                    onChange={e => setApprovalData(prev => ({ ...prev, [req._id]: { ...prev[req._id], authorityLevel: e.target.value } }))}
                  >
                    {config?.authorityLevels?.map(l => (
                      <option key={l.level} value={l.level}>{l.name} (Level {l.level})</option>
                    ))}
                  </select>
                </label>

                <label>Pincodes (comma-separated)
                  <input
                    type="text"
                    placeholder="411001, 411005"
                    value={approvalData[req._id]?.pincodes || ''}
                    onChange={e => setApprovalData(prev => ({ ...prev, [req._id]: { ...prev[req._id], pincodes: e.target.value } }))}
                  />
                </label>
              </div>

              <div className="ta-request-actions">
                <button className="btn btn-success" onClick={() => onApprove(req._id, approvalData[req._id] || {})}>
                  <Check size={16} /> Approve
                </button>
                <button className="btn btn-danger" onClick={() => onReject(req._id)}>
                  <X size={16} /> Reject
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function DepartmentsPanel({ config }) {
  return (
    <div className="ta-departments">
      <h2>Departments & Categories</h2>
      <div className="ta-dept-grid">
        {config?.departments?.map(dept => {
          const categories = config?.categories?.filter(c => c.department === dept.code) || [];
          return (
            <div key={dept.code} className="ta-dept-card">
              <h3>{dept.name}</h3>
              <p className="ta-dept-desc">{dept.description}</p>
              <div className="ta-dept-meta">
                <span className={`dept-type ${dept.authorityOnly ? 'authority' : 'public'}`}>
                  {dept.authorityOnly ? 'Authority Only' : 'Public'}
                </span>
              </div>
              {categories.length > 0 && (
                <div className="ta-dept-cats">
                  <strong>Handles:</strong>
                  {categories.map(c => (
                    <span key={c.code} className="cat-chip">{c.name}</span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BoundariesPanel({ config }) {
  return (
    <div className="ta-boundaries">
      <h2>Configured Boundaries</h2>
      <table className="ta-table">
        <thead>
          <tr><th>Code</th><th>Name</th><th>Type</th><th>Parent</th></tr>
        </thead>
        <tbody>
          {config?.boundaries?.length > 0 ? config.boundaries.map(b => (
            <tr key={b.code}>
              <td><code>{b.code}</code></td>
              <td>{b.name}</td>
              <td><span className={`boundary-type ${b.type}`}>{b.type}</span></td>
              <td>{b.parentCode || '—'}</td>
            </tr>
          )) : (
            <tr><td colSpan={4} className="ta-empty-cell">No boundaries configured</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function ConfigPanel({ config }) {
  return (
    <div className="ta-config">
      <h2>Tenant Configuration</h2>
      <div className="ta-config-grid">
        <div className="ta-config-card">
          <h3>General</h3>
          <dl>
            <dt>Tenant ID</dt><dd>{config?.tenant?.id}</dd>
            <dt>Name</dt><dd>{config?.tenant?.name}</dd>
            <dt>Country</dt><dd>{config?.tenant?.country}</dd>
            <dt>Timezone</dt><dd>{config?.tenant?.timezone}</dd>
          </dl>
        </div>
        <div className="ta-config-card">
          <h3>SLA Configuration</h3>
          <table className="ta-table compact">
            <thead><tr><th>Severity</th><th>Acknowledge</th><th>Resolve</th></tr></thead>
            <tbody>
              {Object.entries(config?.slaHours || {}).map(([sev, times]) => (
                <tr key={sev}>
                  <td><span className={`severity-badge ${sev}`}>{sev}</span></td>
                  <td>{times.acknowledge}h</td>
                  <td>{times.resolve}h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
