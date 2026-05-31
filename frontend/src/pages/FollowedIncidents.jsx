import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { Eye, Clock, AlertTriangle, CheckCircle, Filter, RefreshCw } from 'lucide-react';
import './FollowedIncidents.css';

const STATUS_LABELS = {
  reported: 'Reported',
  under_review: 'Under Review',
  dispatched: 'Dispatched',
  escalated: 'Escalated',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  verified: 'Verified',
  closed: 'Closed',
};

const STATUS_COLORS = {
  reported: 'status-reported',
  under_review: 'status-review',
  dispatched: 'status-dispatched',
  escalated: 'status-escalated',
  in_progress: 'status-progress',
  resolved: 'status-resolved',
  verified: 'status-verified',
  closed: 'status-closed',
};

const SEVERITY_ICONS = {
  critical: '🔴',
  high: '🟠',
  medium: '🟡',
  low: '🟢',
};

export default function FollowedIncidents() {
  const { isLoggedIn } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, total: 0, pages: 0 });
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');

  const loadFollowed = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = { page, limit: 20 };
      if (statusFilter) params.status = statusFilter;
      const data = await api.getFollowedIncidents(params);
      setIncidents(data.incidents || []);
      setPagination(data.pagination || { page: 1, total: 0, pages: 0 });
    } catch (err) {
      console.warn('Failed to load followed incidents', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (!isLoggedIn) return;
    loadFollowed(1);
  }, [isLoggedIn, loadFollowed]);

  const handleStatusChange = (s) => {
    setStatusFilter(s);
    if (s) setSearchParams({ status: s });
    else setSearchParams({});
  };

  const timeAgo = (date) => {
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return `${Math.floor(days / 30)}mo ago`;
  };

  if (!isLoggedIn) {
    return (
      <div className="followed-page">
        <p className="followed-empty-msg">Please log in to see your followed incidents.</p>
      </div>
    );
  }

  return (
    <div className="followed-page">
      <header className="followed-header">
        <div className="followed-header-left">
          <Eye size={22} />
          <h1>Followed Incidents</h1>
          <span className="followed-count">{pagination.total}</span>
        </div>
        <button className="followed-refresh" onClick={() => loadFollowed(pagination.page)} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'spinning' : ''} />
        </button>
      </header>

      <div className="followed-filters">
        <div className="filter-group">
          <Filter size={14} />
          <button className={`filter-chip ${!statusFilter ? 'active' : ''}`} onClick={() => handleStatusChange('')}>All</button>
          <button className={`filter-chip ${statusFilter === 'reported' ? 'active' : ''}`} onClick={() => handleStatusChange('reported')}>Reported</button>
          <button className={`filter-chip ${statusFilter === 'under_review' ? 'active' : ''}`} onClick={() => handleStatusChange('under_review')}>Under Review</button>
          <button className={`filter-chip ${statusFilter === 'in_progress' ? 'active' : ''}`} onClick={() => handleStatusChange('in_progress')}>In Progress</button>
          <button className={`filter-chip ${statusFilter === 'resolved' ? 'active' : ''}`} onClick={() => handleStatusChange('resolved')}>Resolved</button>
        </div>
      </div>

      {loading && incidents.length === 0 ? (
        <div className="loading-center"><div className="spinner" /></div>
      ) : incidents.length === 0 ? (
        <div className="followed-empty">
          <Eye size={48} />
          <h2>No followed incidents</h2>
          <p>When you follow incidents from the feed, they&apos;ll appear here so you can track their progress.</p>
          <Link to="/" className="btn btn-primary">Browse Feed</Link>
        </div>
      ) : (
        <>
          <div className="followed-list">
            {incidents.map(inc => (
              <Link key={inc._id} to={`/incident/${inc._id}`} className="followed-card">
                <div className="fc-left">
                  <span className="fc-severity">{SEVERITY_ICONS[inc.effectiveSeverity || inc.severity] || '⚪'}</span>
                  <div className="fc-info">
                    <strong className="fc-title">{inc.title}</strong>
                    <div className="fc-meta">
                      <span className={`fc-status ${STATUS_COLORS[inc.status] || ''}`}>
                        {STATUS_LABELS[inc.status] || inc.status}
                      </span>
                      <span className="fc-category">{inc.category?.replace(/_/g, ' ')}</span>
                      <span className="fc-area">{inc.areaName}</span>
                    </div>
                  </div>
                </div>
                <div className="fc-right">
                  <div className="fc-votes">
                    <span className="fc-confirm">✓ {inc.confirmCount || 0}</span>
                    <span className="fc-dispute">✗ {inc.disputeCount || 0}</span>
                  </div>
                  <span className="fc-time">{timeAgo(inc.updatedAt || inc.createdAt)}</span>
                  {inc.isUrgent && <span className="fc-urgent">URGENT</span>}
                  {inc.sla?.breached && <span className="fc-breached">SLA BREACHED</span>}
                </div>
              </Link>
            ))}
          </div>

          {pagination.pages > 1 && (
            <div className="followed-pagination">
              <button disabled={pagination.page <= 1} onClick={() => loadFollowed(pagination.page - 1)}>← Previous</button>
              <span>Page {pagination.page} of {pagination.pages}</span>
              <button disabled={pagination.page >= pagination.pages} onClick={() => loadFollowed(pagination.page + 1)}>Next →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
