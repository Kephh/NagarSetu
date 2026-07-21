import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../api';
import { CheckCircle2, XCircle, RefreshCcw } from 'lucide-react';
import './AccessRequestsAdmin.css';

const STATUS_OPTIONS = ['pending', 'approved', 'rejected'];

export default function AccessRequestsAdmin() {
  const { user } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();

  const [status, setStatus] = useState('pending');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState('');
  const [requests, setRequests] = useState([]);
  const [adminNote, setAdminNote] = useState('');

  useEffect(() => {
    if (user && user.role !== 'admin') {
      navigate('/');
      return;
    }
    loadRequests();
  }, [status]);

  async function loadRequests() {
    try {
      setLoading(true);
      const data = await api.getAccessRequests({ status, q });
      setRequests(data.requests || []);
    } catch (err) {
      error(err.message || 'Failed to load access requests');
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove(id) {
    try {
      setActionLoading(id + ':approve');
      await api.approveAccessRequest(id, { adminNote });
      success('Approved. The applicant can now sign in with OTP on the regular login screen.');
      setAdminNote('');
      loadRequests();
    } catch (err) {
      error(err.message || 'Approval failed');
    } finally {
      setActionLoading('');
    }
  }

  async function handleReject(id) {
    try {
      setActionLoading(id + ':reject');
      await api.rejectAccessRequest(id, { adminNote });
      success('Request rejected');
      setAdminNote('');
      loadRequests();
    } catch (err) {
      error(err.message || 'Rejection failed');
    } finally {
      setActionLoading('');
    }
  }

  if (!user || user.role !== 'admin') {
    return <div className="empty-state"><h3>Admin access required</h3></div>;
  }

  return (
    <div className="access-admin-page container animate-fade">
      <div className="access-admin-header">
        <h1>Official Access Requests</h1>
        <button className="icon-btn" onClick={loadRequests} aria-label="Refresh list">
          <RefreshCcw size={16} />
        </button>
      </div>

      <div className="access-admin-filters card">
        <div className="row">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s.toUpperCase()}</option>)}
          </select>
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search org, contact, or phone"
          />
          <button className="btn btn-secondary" onClick={loadRequests}>Search</button>
        </div>

        {status === 'pending' && (
          <div className="row">
            <input
              type="text"
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Admin note (required for reject)"
            />
          </div>
        )}
      </div>

      {loading ? (
        <div className="loading-center"><div className="spinner" /></div>
      ) : requests.length === 0 ? (
        <div className="empty-state card"><h3>No requests found</h3></div>
      ) : (
        <div className="access-request-list">
          {requests.map((r) => (
            <div key={r._id} className="access-request-item card">
              <div className="ari-main">
                <h3>{r.orgName}</h3>
                <p>{r.contactName} | {r.phone}</p>
                <p>Type: {r.type.toUpperCase()} | Status: <strong>{r.status.toUpperCase()}</strong></p>
                <p>Pincodes: {(r.operatingArea?.pincodes || []).join(', ') || 'NA'}</p>
                <p>{r.description || 'No description'}</p>
                {r.adminNote ? <p className="admin-note">Admin note: {r.adminNote}</p> : null}
              </div>

              {r.status === 'pending' && (
                <div className="ari-actions">
                  <button
                    className="btn btn-primary"
                    disabled={actionLoading === r._id + ':approve'}
                    onClick={() => handleApprove(r._id)}
                  >
                    <CheckCircle2 size={16} /> Approve
                  </button>
                  <button
                    className="btn btn-danger"
                    disabled={actionLoading === r._id + ':reject'}
                    onClick={() => handleReject(r._id)}
                  >
                    <XCircle size={16} /> Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
