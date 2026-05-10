import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { getCategoryIcon, getCategoryLabel, SEVERITY_LABELS, STATUS_LABELS, timeAgo } from '../utils';
import { LayoutDashboard, AlertTriangle, Clock, CheckCircle2, Users, Send, X, ChevronRight, MessageSquare, MapPin, BarChart3, TrendingUp, Flame } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Cell, PieChart, Pie } from 'recharts';
import Footer from '../components/Footer';
import './Dashboard.css';

const DEPARTMENTS = [
  { value: 'roads', label: 'Roads Department' },
  { value: 'health', label: 'Health Department' },
  { value: 'police', label: 'Police' },
  { value: 'child_welfare', label: 'Child Welfare' },
  { value: 'environment', label: 'Environment' },
  { value: 'anti_corruption', label: 'Anti-Corruption' },
  { value: 'fire', label: 'Fire Department' },
  { value: 'women_welfare', label: 'Women Welfare' },
  { value: 'general', label: 'General' },
];

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [incidentsByCategory, setIncidentsByCategory] = useState([]);
  const [resolutionTimeTrends, setResolutionTimeTrends] = useState([]);
  const [hotspotAreas, setHotspotAreas] = useState([]);
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [actionModal, setActionModal] = useState(null); // { type, incidentId }
  const [actionInput, setActionInput] = useState('');
  const [actionDept, setActionDept] = useState('');
  const [actionFile, setActionFile] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => { loadData(); }, [statusFilter]);

  async function loadData() {
    try {
      setLoading(true);
      const [statsData, queueData] = await Promise.all([
        api.getDashboardStats(),
        api.workflowQueue({ status: statusFilter || undefined }),
      ]);
      setStats(statsData.stats);
      setIncidentsByCategory(statsData.incidentsByCategory || []);
      setResolutionTimeTrends(statsData.resolutionTimeTrends || []);
      setHotspotAreas(statsData.hotspotAreas || []);
      setQueue(queueData.incidents || []);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }

  const doAction = async (type, id) => {
    setActionLoading(true);
    try {
      switch (type) {
        case 'review':
          await api.workflowReview(id); break;
        case 'dispatch':
          await api.workflowDispatch(id, actionInput); break;
        case 'escalate':
          await api.workflowEscalate(id, actionDept, actionInput); break;
        case 'accept':
          await api.workflowAccept(id, actionInput); break;
        case 'resolve': {
          if (!actionFile) throw new Error('Resolution proof photo is required');
          const formData = new FormData();
          formData.append('note', actionInput);
          formData.append('proof', actionFile);
          await api.workflowResolve(id, formData);
          break;
        }
        case 'close':
          await api.workflowClose(id, actionInput); break;
        case 'field-report':
          await api.workflowFieldReport(id, actionInput); break;
        case 'mark-not-urgent':
          await api.workflowMarkNotUrgent(id); break;
        case 'contact':
          await api.requestContact(id, actionInput); break;
      }
      setActionModal(null);
      setActionInput('');
      setActionDept('');
      setActionFile(null);
      loadData();
    } catch (err) { alert(err.message); }
    finally { setActionLoading(false); }
  };

  if (!user || !['ngo', 'authority', 'admin'].includes(user.role)) {
    return <div className="empty-state"><h3>Dashboard access restricted</h3><p>Only NGO and Authority accounts can access this page.</p></div>;
  }

  return (
    <div className="dashboard-page container animate-fade">
      <div className="dash-header">
        <h1><LayoutDashboard size={22} /> Dashboard</h1>
        <span className="dash-org">{user.organization?.name || user.name} · {user.role.toUpperCase()}</span>
      </div>

      {/* Stats row */}
      {stats && (
        <div className="dash-stats">
          <div className="dash-stat">
            <span className="ds-value">{stats.active}</span>
            <span className="ds-label">Active</span>
          </div>
          <div className="dash-stat">
            <span className="ds-value">{stats.underReview}</span>
            <span className="ds-label">Under Review</span>
          </div>
          <div className="dash-stat warn">
            <span className="ds-value">{stats.slaBreached}</span>
            <span className="ds-label">SLA Breached</span>
          </div>
          <div className="dash-stat good">
            <span className="ds-value">{stats.resolvedToday}</span>
            <span className="ds-label">Resolved Today</span>
          </div>
        </div>
      )}

      {/* Analytics Grid */}
      {stats && (
        <div className="dash-analytics-grid">
          {/* Resolution Trends */}
          <div className="analytics-card">
            <h3 className="ac-title"><TrendingUp size={16} /> Resolution Time Trends (Last 7 Days)</h3>
            <div className="ac-chart">
              {resolutionTimeTrends.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={resolutionTimeTrends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(tick) => tick.substring(5)} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                    <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: '8px' }} />
                    <Line type="monotone" dataKey="avgTime" name="Avg Hours" stroke="var(--teal)" strokeWidth={3} dot={{ r: 4, fill: 'var(--teal)' }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="ac-empty">No resolution data in last 7 days</div>
              )}
            </div>
          </div>

          {/* Categories */}
          <div className="analytics-card">
            <h3 className="ac-title"><BarChart3 size={16} /> Incidents by Category</h3>
            <div className="ac-chart">
              {incidentsByCategory.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={incidentsByCategory} layout="vertical" margin={{ top: 0, right: 0, left: -10, bottom: 0 }}>
                    <XAxis type="number" hide />
                    <YAxis dataKey="name" type="category" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} width={90} tickFormatter={(tick) => getCategoryLabel(tick)} />
                    <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} contentStyle={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: '8px' }} />
                    <Bar dataKey="value" name="Count" radius={[0, 4, 4, 0]}>
                      {incidentsByCategory.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={`hsl(${(index * 45) % 360}, 70%, 60%)`} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="ac-empty">No category data</div>
              )}
            </div>
          </div>

          {/* Hotspots */}
          <div className="analytics-card">
            <h3 className="ac-title"><Flame size={16} color="var(--severity-critical)" /> Critical Hotspots</h3>
            <div className="ac-hotspots">
              {hotspotAreas.length > 0 ? hotspotAreas.map((area, i) => (
                <div key={area.area} className="hotspot-item">
                  <div className="hs-rank">{i + 1}</div>
                  <div className="hs-info">
                    <h4>{area.area}</h4>
                    <span>{area.count} active ({area.urgent} urgent)</span>
                  </div>
                </div>
              )) : (
                <div className="ac-empty" style={{ height: '100%' }}>No active hotspots</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="dash-filters">
        {['', 'reported', 'under_review', 'dispatched', 'escalated', 'in_progress'].map(s => (
          <button key={s} className={`dash-filter-chip ${statusFilter === s ? 'active' : ''}`}
            onClick={() => setStatusFilter(s)}>
            {s ? STATUS_LABELS[s] || s : 'All'}
          </button>
        ))}
      </div>

      {/* Queue */}
      {loading ? (
        <div className="loading-center"><div className="spinner" /></div>
      ) : (
        <div className="dash-queue">
          {queue.length === 0 && <div className="empty-state"><h3>No incidents in queue</h3></div>}
          {queue.map(inc => {
            const sev = inc.effectiveSeverity || inc.severity;
            const slaBreach = inc.sla?.breached;
            return (
              <div key={inc._id} className={`dq-item ${slaBreach ? 'breach' : ''}`}>
                <div className="dq-main" onClick={() => navigate(`/incident/${inc._id}`)}>
                  <div className="dq-top">
                    <span className="dq-category">{getCategoryIcon(inc.category)} {getCategoryLabel(inc.category)}</span>
                    <span className={`badge badge-${sev}`}>{SEVERITY_LABELS[sev]}</span>
                    {inc.isUrgent && <span className="badge badge-urgent">🚨</span>}
                    <span className="badge" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>{STATUS_LABELS[inc.status]}</span>
                    {slaBreach && <span className="badge sla-badge">⏳ SLA Breached</span>}
                  </div>
                  <h3 className="dq-title">{inc.title}</h3>
                  <div className="dq-meta">
                    <span><MapPin size={12} /> {inc.areaName}</span>
                    <span><Clock size={12} /> {timeAgo(inc.createdAt)}</span>
                    <span>▲ {inc.confirmCount || 0} ▼ {inc.disputeCount || 0}</span>
                  </div>
                </div>

                <div className="dq-actions">
                  {inc.status === 'reported' && (
                    <button className="dq-btn primary" onClick={() => doAction('review', inc._id)}>
                      Take Review
                    </button>
                  )}
                  {inc.status === 'under_review' && user.role === 'ngo' && (
                    <button className="dq-btn" onClick={() => setActionModal({ type: 'dispatch', incidentId: inc._id })}>
                      Dispatch
                    </button>
                  )}
                  {['under_review', 'dispatched'].includes(inc.status) && user.role === 'ngo' && (
                    <button className="dq-btn" onClick={() => setActionModal({ type: 'escalate', incidentId: inc._id })}>
                      Escalate
                    </button>
                  )}
                  {inc.status === 'escalated' && user.role === 'authority' && (
                    <button className="dq-btn primary" onClick={() => setActionModal({ type: 'accept', incidentId: inc._id })}>
                      Accept
                    </button>
                  )}
                  {!['resolved', 'verified', 'closed', 'reported'].includes(inc.status) && (
                    <>
                      <button className="dq-btn good" onClick={() => setActionModal({ type: 'resolve', incidentId: inc._id })}>
                        Resolve
                      </button>
                      <button className="dq-btn" onClick={() => setActionModal({ type: 'field-report', incidentId: inc._id })}>
                        <MessageSquare size={13} />
                      </button>
                    </>
                  )}
                  {inc.isUrgent && (
                    <button className="dq-btn warn" onClick={() => doAction('mark-not-urgent', inc._id)}>
                      Not Urgent
                    </button>
                  )}
                  <button className="dq-btn ghost" onClick={() => setActionModal({ type: 'contact', incidentId: inc._id })}>
                    <Users size={13} />
                  </button>
                  <button className="dq-btn ghost" onClick={() => navigate(`/incident/${inc._id}`)}>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Action Modal */}
      {actionModal && (
        <div className="modal-overlay" onClick={() => setActionModal(null)}>
          <div className="action-modal" onClick={e => e.stopPropagation()}>
            <div className="am-header">
              <h3>{
                actionModal.type === 'dispatch' ? 'Dispatch Volunteer' :
                  actionModal.type === 'escalate' ? 'Escalate to Department' :
                    actionModal.type === 'accept' ? 'Accept & Assign Officer' :
                      actionModal.type === 'resolve' ? 'Mark Resolved' :
                        actionModal.type === 'close' ? 'Close Without Action' :
                          actionModal.type === 'field-report' ? 'Add Field Report' :
                            actionModal.type === 'contact' ? 'Request Contact' :
                              'Action'
              }</h3>
              <button className="icon-btn" onClick={() => setActionModal(null)}><X size={18} /></button>
            </div>
            <div className="am-body">
              {actionModal.type === 'escalate' && (
                <div className="am-field">
                  <label>Department</label>
                  <select value={actionDept} onChange={e => setActionDept(e.target.value)}>
                    <option value="">Select department…</option>
                    {DEPARTMENTS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </div>
              )}
              {actionModal.type === 'resolve' && (
                <div className="am-field">
                  <label>Resolution Proof Photo (Required)</label>
                  <input type="file" accept="image/*" onChange={e => setActionFile(e.target.files[0])} />
                </div>
              )}
              <div className="am-field">
                <label>{
                  actionModal.type === 'dispatch' ? 'Volunteer name' :
                    actionModal.type === 'escalate' ? 'Escalation note' :
                      actionModal.type === 'accept' ? 'Officer name' :
                        actionModal.type === 'resolve' ? 'Resolution note' :
                          actionModal.type === 'close' ? 'Reason for closing (public)' :
                            actionModal.type === 'field-report' ? 'Field report' :
                              actionModal.type === 'contact' ? 'Reason for contact request' :
                                'Note'
                }</label>
                <textarea value={actionInput} onChange={e => setActionInput(e.target.value)}
                  rows={3} maxLength={500} placeholder="Enter details…" />
              </div>
            </div>
            <div className="am-footer">
              <button className="btn btn-ghost" onClick={() => setActionModal(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={actionLoading || (!actionInput.trim() && actionModal.type !== 'dispatch' && actionModal.type !== 'resolve') || (actionModal.type === 'resolve' && !actionFile)}
                onClick={() => doAction(actionModal.type, actionModal.incidentId)}>
                {actionLoading ? <div className="spinner" style={{ width: 16, height: 16 }} /> : <><Send size={14} /> Submit</>}
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}


