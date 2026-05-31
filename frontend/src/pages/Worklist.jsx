import { useState, useEffect } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import IncidentCard from '../components/IncidentCard';
import { ClipboardList, FileText, UserPlus, CheckCircle, X, Building2 } from 'lucide-react';
import './Worklist.css';

export default function Worklist() {
  const { user } = useAuth();
  const { success, error: toastError } = useToast();
  const [activeTab, setActiveTab] = useState('requests'); // 'requests' | 'worklist' | 'tagging'
  const [subTab, setSubTab] = useState('active'); // 'active' | 'history'
  const [incidents, setIncidents] = useState([]);
  const [tagRequests, setTagRequests] = useState([]);
  const [unverifiedGroups, setUnverifiedGroups] = useState([]);
  const [accessRequests, setAccessRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tenantConfig, setTenantConfig] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState('');

  // Approve dialog state
  const [approveDialog, setApproveDialog] = useState(null);
  const [approveData, setApproveData] = useState({
    role: 'member',
    validFrom: new Date().toISOString().split('T')[0],
    validTo: '',
    description: ''
  });

  // Check if user is official (NGO/Authority/Admin)
  const isOfficial = ['ngo', 'authority', 'admin'].includes(user?.role);
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (isOfficial) setActiveTab('worklist');
  }, [isOfficial]);

  useEffect(() => {
    api.getTenantConfig()
      .then(setTenantConfig)
      .catch(() => setTenantConfig(null));
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'requests') {
        const data = await api.getMyPosts({ view: subTab, page: 1 });
        setIncidents(data.posts || []);
      } else if (activeTab === 'worklist' && isOfficial) {
        const data = await api.workflowQueue({ view: subTab, limit: 50, category: categoryFilter || undefined });
        setIncidents(data.incidents || []);
      } else if (activeTab === 'tagging' && isOfficial) {
        const data = await api.getTagRequests();
        setTagRequests(data.requests || []);
      } else if (activeTab === 'verifications' && isAdmin) {
        const data = await api.getUnverifiedGroups();
        setUnverifiedGroups(data.groups || []);
      } else if (activeTab === 'access_requests' && isAdmin) {
        const data = await api.getAccessRequests('pending');
        setAccessRequests(data.requests || []);
      }
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeTab, subTab, isOfficial, isAdmin, categoryFilter]);

  const handleApprove = async (e) => {
    e.preventDefault();
    try {
      await api.approveTagRequest(approveDialog.groupId._id, approveDialog._id, {
        role: approveData.role,
        validTo: approveData.validTo || null,
        description: approveData.description,
      });
      success('Join request approved');
      setApproveDialog(null);
      fetchData();
    } catch (err) {
      toastError(err.message || 'Approval failed');
    }
  };

  const handleReject = async (groupId, tagId) => {
    const reason = window.prompt('Reason for rejection (optional):');
    if (reason === null) return; // cancelled
    try {
      await api.rejectTagRequest(groupId, tagId, reason);
      success('Join request rejected');
      fetchData();
    } catch (err) {
      toastError(err.message || 'Rejection failed');
    }
  };

  const handleVerifyGroup = async (groupId) => {
    try {
      await api.verifyGroup(groupId);
      success('Group successfully verified and activated');
      fetchData();
    } catch (err) {
      toastError(err.message || 'Verification failed');
    }
  };

  const handleRejectGroup = async (groupId) => {
    if (!window.confirm('Are you sure you want to reject and delete this group request?')) return;
    try {
      await api.rejectGroup(groupId);
      success('Group request rejected and deleted');
      fetchData();
    } catch (err) {
      toastError(err.message || 'Rejection failed');
    }
  };

  const handleAddressAccessRequest = async (id, status) => {
    const note = window.prompt(`Admin note for marking as ${status}:`);
    if (note === null) return;
    try {
      await api.updateAccessRequest(id, { status, adminNote: note });
      success(`Access request marked as ${status}`);
      fetchData();
    } catch (err) {
      toastError(err.message || 'Failed to update access request');
    }
  };

  return (
    <div className="worklist-page container animate-fade">
      <header className="worklist-header">
        <h1 className="page-title">My Requests & Worklist</h1>
        <p className="page-subtitle">Track your reported issues and pending tasks.</p>
      </header>

      <div className="worklist-tabs">
        <button className={`tab-btn ${activeTab === 'requests' ? 'active' : ''}`} onClick={() => { setActiveTab('requests'); setSubTab('active'); }}>
          <FileText size={18} /> My Requests
        </button>
        {isOfficial && (
          <>
            <button className={`tab-btn ${activeTab === 'worklist' ? 'active' : ''}`} onClick={() => { setActiveTab('worklist'); setSubTab('active'); }}>
              <ClipboardList size={18} /> My Worklist
            </button>
            <button className={`tab-btn ${activeTab === 'tagging' ? 'active' : ''}`} onClick={() => { setActiveTab('tagging'); }}>
              <UserPlus size={18} /> Tag Requests {tagRequests.length > 0 && <span className="tab-badge">{tagRequests.length}</span>}
            </button>
          </>
        )}
        {isAdmin && (
          <>
            <button className={`tab-btn ${activeTab === 'verifications' ? 'active' : ''}`} onClick={() => setActiveTab('verifications')}>
              <CheckCircle size={18} /> Group Verifications {unverifiedGroups.length > 0 && <span className="tab-badge">{unverifiedGroups.length}</span>}
            </button>
            <button className={`tab-btn ${activeTab === 'access_requests' ? 'active' : ''}`} onClick={() => setActiveTab('access_requests')}>
              <Building2 size={18} /> Access Requests {accessRequests.length > 0 && <span className="tab-badge">{accessRequests.length}</span>}
            </button>
          </>
        )}
      </div>

      {['requests', 'worklist'].includes(activeTab) && (
        <div className="worklist-subtabs">
          <button className={`subtab-btn ${subTab === 'active' ? 'active' : ''}`} onClick={() => setSubTab('active')}>Active</button>
          <button className={`subtab-btn ${subTab === 'history' ? 'active' : ''}`} onClick={() => setSubTab('history')}>History</button>
        </div>
      )}

      {activeTab === 'worklist' && isOfficial && (
        <div className="worklist-filters">
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="">All assigned categories</option>
            {(tenantConfig?.categories || []).map((category) => (
              <option key={category.code} value={category.code}>{category.name}</option>
            ))}
          </select>
          {user?.organization?.department && (
            <span className="scope-pill">{user.organization.department.replace(/_/g, ' ')}</span>
          )}
        </div>
      )}

      <div className="worklist-content">
        {loading ? (
          <div className="loading-center"><div className="spinner" /></div>
        ) : activeTab === 'verifications' && isAdmin ? (
          <div className="tagging-list stagger">
            {unverifiedGroups.length > 0 ? (
              unverifiedGroups.map(group => (
                <div key={group._id} className="tag-req-card card">
                  <div className="trc-info">
                    <strong>{group.name} <span>({group.type.toUpperCase()})</span></strong>
                    <div className="trc-group">Requested by: <b>{group.requester?.name || 'Unknown'}</b> ({group.requester?.readableId})</div>
                    {group.description && <div className="trc-reason">Description: {group.description}</div>}
                    <div className="trc-meta">Dept: {group.department?.replace('_', ' ')} • Pincodes: {group.operatingArea?.pincodes?.join(', ')} • Date: {new Date(group.createdAt).toLocaleDateString()}</div>
                  </div>
                  <div className="trc-actions">
                    <button className="btn-approve" onClick={() => handleVerifyGroup(group._id)}><CheckCircle size={16}/> Verify</button>
                    <button className="btn-reject" onClick={() => handleRejectGroup(group._id)}><X size={16}/> Reject</button>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <CheckCircle size={40} />
                <p>No groups pending verification.</p>
              </div>
            )}
          </div>
        ) : activeTab === 'access_requests' && isAdmin ? (
          <div className="tagging-list stagger">
            {accessRequests.length > 0 ? (
              accessRequests.map(req => (
                <div key={req._id} className="tag-req-card card">
                  <div className="trc-info">
                    <strong>{req.orgName} <span>({req.type.toUpperCase()})</span></strong>
                    <div className="trc-group">Contact: <b>{req.contactName}</b> • {req.phone} {req.email ? `• ${req.email}` : ''}</div>
                    {req.description && <div className="trc-reason">Purpose: {req.description}</div>}
                    <div className="trc-meta">Dept: {req.department?.replace('_', ' ')} • Pincodes: {req.operatingArea?.pincodes?.join(', ')} • Date: {new Date(req.createdAt).toLocaleDateString()}</div>
                  </div>
                  <div className="trc-actions">
                    <button className="btn-approve" onClick={() => handleAddressAccessRequest(req._id, 'approved')}><CheckCircle size={16}/> Mark Approved</button>
                    <button className="btn-reject" onClick={() => handleAddressAccessRequest(req._id, 'rejected')}><X size={16}/> Mark Rejected</button>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <Building2 size={40} />
                <p>No pending access requests.</p>
              </div>
            )}
          </div>
        ) : activeTab === 'tagging' ? (
          <div className="tagging-list stagger">
            {tagRequests.length > 0 ? (
              tagRequests.map(req => (
                <div key={req._id} className="tag-req-card card">
                  <div className="trc-info">
                    <strong>{req.userId.name || 'Citizen'} <span>({req.userId.readableId})</span></strong>
                    <div className="trc-group">Requested to join: <b>{req.groupId.name}</b></div>
                    {req.description && <div className="trc-reason">Reason: {req.description}</div>}
                    <div className="trc-meta">Tier: {req.userId.karma?.tier?.replace('_', ' ')} • Date: {new Date(req.createdAt).toLocaleDateString()}</div>
                  </div>
                  <div className="trc-actions">
                    <button className="btn-approve" onClick={() => setApproveDialog(req)}><CheckCircle size={16}/> Approve</button>
                    <button className="btn-reject" onClick={() => handleReject(req.groupId._id, req._id)}><X size={16}/> Reject</button>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <UserPlus size={40} />
                <p>No pending tag requests.</p>
              </div>
            )}
          </div>
        ) : incidents.length > 0 ? (
          <div className="feed-grid stagger">
            {incidents.map((inc, i) => (
              <IncidentCard key={inc._id} incident={inc} style={{ animationDelay: `${(i % 8) * 0.05}s` }} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <h3>No incidents found</h3>
            <p>{activeTab === 'requests' ? "You haven't reported any issues yet." : "You have no pending tasks in your worklist."}</p>
          </div>
        )}
      </div>

      {/* Approval Modal */}
      {approveDialog && (
        <div className="modal-overlay animate-fade">
          <div className="modal-content approve-dialog card">
            <h2>Approve Request</h2>
            <p className="modal-subtitle">Configure access for {approveDialog.userId.name}</p>
            <form onSubmit={handleApprove} className="tag-form">
              <div className="form-group">
                <label>Role</label>
                <select value={approveData.role} onChange={e => setApproveData({...approveData, role: e.target.value})}>
                  <option value="member">Member</option>
                  <option value="staff">Staff (Operational)</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="form-group">
                <label>Valid To (Optional)</label>
                <input type="date" value={approveData.validTo} onChange={e => setApproveData({...approveData, validTo: e.target.value})} min={approveData.validFrom} />
                <span className="field-hint">Leave empty for indefinite access</span>
              </div>
              <div className="form-group">
                <label>Description / Reason</label>
                <input type="text" value={approveData.description} onChange={e => setApproveData({...approveData, description: e.target.value})} placeholder="e.g. Approved as volunteer" />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={() => setApproveDialog(null)}>Cancel</button>
                <button type="submit" className="btn-primary">Approve Access</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
