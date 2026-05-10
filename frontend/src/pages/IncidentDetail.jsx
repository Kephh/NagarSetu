import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, UPLOAD_URL } from '../api';
import { useAuth } from '../context/AuthContext';
import { getCategoryIcon, getCategoryLabel, SEVERITY_LABELS, STATUS_LABELS, timeAgo, shareToWhatsApp } from '../utils';
import { useToast } from '../context/ToastContext';
import { ChevronUp, ChevronDown, MessageCircle, Share2, MapPin, Clock, Bookmark, BookmarkCheck, Send, Navigation, CheckCircle2, XCircle, FileText, AlertTriangle, Lock } from 'lucide-react';
import Footer from '../components/Footer';
import './IncidentDetail.css';

export default function IncidentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isLoggedIn, user } = useAuth();
  const { success, error, info } = useToast();
  const [incident, setIncident] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [loading, setLoading] = useState(true);
  const [voted, setVoted] = useState(null);
  const [following, setFollowing] = useState(false);
  const [contradiction, setContradiction] = useState(null);
  const [resolvingNote, setResolvingNote] = useState('');
  const [resolvingProofPhoto, setResolvingProofPhoto] = useState(null);
  const [showResolve, setShowResolve] = useState(false);
  const [presenceCount, setPresenceCount] = useState(0);
  const [hereNowClaiming, setHereNowClaiming] = useState(false);
  const [timeline, setTimeline] = useState([]);
  const [contactRequests, setContactRequests] = useState([]);

  // Workflow states
  const [workflowAction, setWorkflowAction] = useState(null);
  const [workflowInputs, setWorkflowInputs] = useState({ name: '', department: '', note: '' });
  const [workflowLoading, setWorkflowLoading] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [incData, cmtData] = await Promise.all([
          api.getIncident(id),
          api.getComments(id),
        ]);
        setIncident(incData.incident);
        setComments(cmtData.comments || []);
        setVoted(incData.incident.userVote);
        setFollowing(incData.incident.isFollowing);
        setPresenceCount(incData.incident.verifiedByPresent || 0);

        // Load contradiction if exists
        if (incData.incident.hasContradiction) {
          try {
            const cData = await api.getContradiction(id);
            if (cData.alternative) setContradiction(cData.alternative);
          } catch { }
        }

        // Load timeline
        try {
          const tData = await api.getTimeline(id);
          setTimeline(tData.timeline || []);
        } catch { }

        // Load contact requests if citizen and logged in
        if (isLoggedIn && user && incData.incident.poster?._id === user._id) {
          try {
            const crData = await api.getMyContactRequests();
            setContactRequests(crData.requests || []);
          } catch { }
        }
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    }
    load();
  }, [id]);

  const handleVote = async (type) => {
    if (!isLoggedIn) { navigate('/login'); return; }
    try {
      const data = await api.vote(id, type);
      setIncident(prev => ({ ...prev, confirmCount: data.confirmCount, disputeCount: data.disputeCount }));
      setVoted(type);
      if (data.verifiedByPresent !== undefined) setPresenceCount(data.verifiedByPresent);
    } catch (err) { error(err.message || 'Failed to vote'); }
  };

  const handleHereNow = async (type) => {
    if (!isLoggedIn) { navigate('/login'); return; }
    setHereNowClaiming(true);
    try {
      // Get current GPS
      const pos = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 });
      });
      const data = await api.vote(id, type, pos.coords.latitude, pos.coords.longitude, true);
      setIncident(prev => ({ ...prev, confirmCount: data.confirmCount, disputeCount: data.disputeCount }));
      setVoted(type);
      if (data.verifiedByPresent !== undefined) setPresenceCount(data.verifiedByPresent);
      success("Location verified successfully!");
    } catch (err) {
      error('GPS or vote failed: ' + (err.message || 'Unknown error'));
    } finally { setHereNowClaiming(false); }
  };

  const handleFollow = async () => {
    if (!isLoggedIn) return;
    try {
      const data = await api.followIncident(id);
      setFollowing(data.isFollowing);
      if (data.isFollowing) success("Following this incident");
    } catch (err) { error(err.message || 'Failed to follow'); }
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      const data = await api.addComment(id, commentText.trim());
      setComments(prev => [data.comment, ...prev]);
      setCommentText('');
      setIncident(prev => ({ ...prev, commentCount: (prev.commentCount || 0) + 1 }));
      success("Comment added");
    } catch (err) { error(err.message || 'Failed to add comment'); }
  };

  const handleResolve = async () => {
    if (!resolvingProofPhoto) {
      error("Please upload a resolution proof photo.");
      return;
    }
    try {
      const formData = new FormData();
      formData.append('note', resolvingNote);
      formData.append('proof', resolvingProofPhoto);
      await api.resolveIncident(id, formData);
      setIncident(prev => ({
        ...prev,
        status: 'resolved',
        resolutionProof: { note: resolvingNote, url: URL.createObjectURL(resolvingProofPhoto) } // Optimistic update
      }));
      setShowResolve(false);
      success("Incident marked as resolved!");
    } catch (err) { error(err.message || 'Resolution failed'); }
  };

  const handleVerify = async () => {
    try {
      await api.verifyResolution(id);
      setIncident(prev => ({ ...prev, status: 'verified' }));
      success("Resolution verified!");
    } catch (err) { error(err.message || 'Verification failed'); }
  };

  const handleWorkflowAction = async (actionType) => {
    setWorkflowLoading(true);
    try {
      if (actionType === 'review') {
        await api.workflowReview(id);
        success("Incident taken under review");
      } else if (actionType === 'dispatch') {
        if (!workflowInputs.name) throw new Error("Volunteer name is required");
        await api.workflowDispatch(id, workflowInputs.name);
        success("Volunteer dispatched");
      } else if (actionType === 'escalate') {
        if (!workflowInputs.department) throw new Error("Department is required");
        await api.workflowEscalate(id, workflowInputs.department, workflowInputs.note);
        success("Incident escalated");
      } else if (actionType === 'accept') {
        await api.workflowAccept(id, workflowInputs.name);
        success("Escalation accepted");
      } else if (actionType === 'field-report') {
        if (!workflowInputs.note) throw new Error("Report note is required");
        await api.workflowFieldReport(id, workflowInputs.note, null);
        success("Field report added");
        // Reload timeline
        const tData = await api.getTimeline(id);
        setTimeline(tData.timeline || []);
      } else if (actionType === 'close') {
        if (!workflowInputs.note) throw new Error("Reason is required");
        await api.workflowClose(id, workflowInputs.note);
        success("Incident closed");
      }
      
      // Reload incident data after action
      const data = await api.getIncident(id);
      setIncident(data.incident);
      setWorkflowAction(null);
      setWorkflowInputs({ name: '', department: '', note: '' });
    } catch (err) {
      error(err.message || `Failed to perform action`);
    } finally {
      setWorkflowLoading(false);
    }
  };

  const handleContradictionVote = async (side, withPresence = false) => {
    if (!isLoggedIn) { navigate('/login'); return; }
    let lat, lng;
    try {
      if (withPresence) {
        setHereNowClaiming(true);
        const pos = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 });
        });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      }
      const data = await api.voteContradiction(id, side, lat, lng, withPresence);
      setIncident(prev => ({ ...prev, confirmCount: data.confirmCount, disputeCount: data.disputeCount }));
      if (data.verifiedByPresent !== undefined) setPresenceCount(data.verifiedByPresent);
      if (data.verifiedPresence) {
        success("Location verified successfully!");
      }
    } catch (err) {
      error(err.message || 'Failed to vote');
    } finally {
      if (withPresence) setHereNowClaiming(false);
    }
  };

  if (loading) return <div className="loading-center"><div className="spinner" /></div>;
  if (!incident) return <div className="empty-state"><h3>Incident not found</h3></div>;

  const sev = incident.effectiveSeverity || incident.severity;
  const canResolve = isLoggedIn && (
    incident.poster?._id === user?._id || ['authority', 'ngo', 'admin'].includes(user?.role)
  );
  const isWorkflowUser = isLoggedIn && ['ngo', 'authority', 'admin'].includes(user?.role);
  const DEPARTMENTS = ['roads', 'health', 'police', 'child_welfare', 'environment', 'anti_corruption', 'fire', 'women_welfare', 'general'];

  return (
    <div className="detail-page animate-fade">
      <div className="detail-content">
        <div className="detail-layout">

        {/* Left Pane */}
        <div className="detail-main">
          <article className="detail-card">
            <div className="detail-header">
              <div className="detail-meta">
                <span className="ic-category">{getCategoryIcon(incident.category)} {getCategoryLabel(incident.category)}</span>
                <span className={`badge badge-${sev}`}>{SEVERITY_LABELS[sev]}</span>
                {incident.isUrgent && <span className="badge badge-urgent">🚨 Urgent</span>}
                <span className="badge" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>{STATUS_LABELS[incident.status]}</span>
                {incident.sla?.breached && incident.sla?.breachCount >= 2 && (
                  <span className="badge sla-badge">⏳ Awaiting Response</span>
                )}
              </div>
              <div className="detail-actions-top">
                <button className="btn btn-ghost btn-sm" onClick={handleFollow}>
                  {following ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                  {following ? 'Following' : 'Follow'}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => shareToWhatsApp(incident)}>
                  <Share2 size={16} /> Share
                </button>
              </div>
            </div>

            <h1 className="detail-title">{incident.title}</h1>
            {incident.description && <p className="detail-desc">{incident.description}</p>}

            <div className="detail-location">
              <MapPin size={14} /> {incident.areaName}
              {incident.pincode && <span> · {incident.pincode}</span>}
            </div>

            <div className="detail-time"><Clock size={13} /> {timeAgo(incident.createdAt)}</div>

            {/* ─── Photo / Before & After ─── */}
            {['resolved', 'verified'].includes(incident.status) && incident.resolutionProof ? (
              <div className="before-after-container">
                {incident.photo ? (
                  <>
                    <div className="ba-image-wrapper">
                      <div className="ba-label">Before</div>
                      {incident.photo.restricted ? (
                        <div className="restricted-media-placeholder">
                          <Lock size={24} />
                          <span>Evidence Locker</span>
                        </div>
                      ) : (
                        <img src={incident.photo.url.startsWith('blob:') ? incident.photo.url : `${UPLOAD_URL}${incident.photo.url}`} alt="Before" />
                      )}
                    </div>
                    <div className="ba-image-wrapper">
                      <div className="ba-label ba-label-after">After</div>
                      {incident.resolutionProof.restricted ? (
                        <div className="restricted-media-placeholder">
                          <Lock size={24} />
                          <span>Evidence Locker</span>
                        </div>
                      ) : (
                        <img src={incident.resolutionProof.url.startsWith('blob:') ? incident.resolutionProof.url : `${UPLOAD_URL}${incident.resolutionProof.url}`} alt="After" />
                      )}
                    </div>
                  </>
                ) : (
                  <div className="ba-image-wrapper full-width">
                    <div className="ba-label ba-label-after">Resolution Proof</div>
                    {incident.resolutionProof.restricted ? (
                      <div className="restricted-media-placeholder">
                        <Lock size={24} />
                        <span>Evidence Locker</span>
                      </div>
                    ) : (
                      <img src={incident.resolutionProof.url.startsWith('blob:') ? incident.resolutionProof.url : `${UPLOAD_URL}${incident.resolutionProof.url}`} alt="After" />
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {incident.video && (
                  <div className="detail-video" style={{ width: '100%', borderRadius: 'var(--radius-md)', overflow: 'hidden', background: '#000' }}>
                    {incident.video.restricted ? (
                      <div className="restricted-media-placeholder" style={{ padding: '4rem 2rem' }}>
                        <Lock size={24} />
                        <span>Evidence Locker: Video Restricted</span>
                      </div>
                    ) : (
                      <video 
                        src={`${UPLOAD_URL}${incident.video.url}`} 
                        autoPlay 
                        muted 
                        loop 
                        controls 
                        playsInline
                        style={{ width: '100%', display: 'block', maxHeight: '400px' }} 
                      />
                    )}
                  </div>
                )}
                {incident.photo ? (
                  <div className="detail-photo">
                    {incident.photo.restricted ? (
                      <div className="restricted-media-placeholder">
                        <Lock size={24} />
                        <span>Evidence Locker: Media Restricted</span>
                      </div>
                    ) : (
                      <img src={`${UPLOAD_URL}${incident.photo.url}`} alt="" />
                    )}
                  </div>
                ) : !incident.video && (
                  <div className="detail-photo">
                    <img src={`${UPLOAD_URL}/uploads/default.png`} alt="Default Preview" style={{ opacity: 0.8 }} />
                  </div>
                )}
              </div>
            )}

            {incident.postedBy && <div className="detail-posted-by">{incident.postedBy}</div>}

            {/* ─── Votes + I Am Here Now ─── */}
            <div className="detail-votes">
              <button className={`vote-big vote-up ${voted === 'confirm' ? 'voted' : ''}`} onClick={() => handleVote('confirm')}>
                <ChevronUp size={22} />
                <span className="vote-count">{incident.confirmCount || 0}</span>
                <span className="vote-label">Confirms</span>
              </button>
              <button className={`vote-big vote-down ${voted === 'dispute' ? 'voted' : ''}`} onClick={() => handleVote('dispute')}>
                <ChevronDown size={22} />
                <span className="vote-count">{incident.disputeCount || 0}</span>
                <span className="vote-label">Disputes</span>
              </button>
            </div>

            {/* "I am here now" verification */}
            {isLoggedIn && !['resolved', 'verified', 'closed'].includes(incident.status) && (
              <div className="here-now-section">
                <button className={`here-now-btn ${hereNowClaiming ? 'loading' : ''}`}
                  onClick={() => handleHereNow('confirm')}
                  disabled={hereNowClaiming}>
                  <Navigation size={15} />
                  <span>{hereNowClaiming ? 'Verifying GPS…' : 'I am here now — confirm'}</span>
                </button>
                {presenceCount > 0 && (
                  <span className="presence-badge">🟢 {presenceCount} verified on-site</span>
                )}
              </div>
            )}

            {presenceCount > 0 && !isLoggedIn && (
              <div className="presence-badge standalone">🟢 {presenceCount} people verified on-site</div>
            )}

            {/* ─── Duplicate Panel ─── */}
            {incident.isDuplicate && (
              <div className="contradiction-panel" style={{ background: 'rgba(59, 130, 246, 0.05)', borderColor: 'rgba(59, 130, 246, 0.2)' }}>
                <div className="cp-header" style={{ color: '#2563eb' }}>
                  <span>🔄 Potential duplicate report</span>
                </div>
                <div className="cp-vote-prompt" style={{ padding: '0.8rem' }}>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '0.6rem' }}>
                    This report has been automatically flagged as a potential duplicate of an existing report based on location and text similarity.
                  </p>
                  <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/incident/${incident.duplicateOf}`)}>
                    <Navigation size={14} /> View original report
                  </button>
                </div>
              </div>
            )}

            {/* ─── Contradiction Panel ─── */}
            {incident.hasContradiction && contradiction && (
              <div className="contradiction-panel">
                <div className="cp-header">
                  <span>⚠️ Contradicting report</span>
                </div>
                <div className="cp-alt-card" onClick={() => navigate(`/incident/${contradiction._id}`)}>
                  <div className="cp-alt-meta">
                    <span>{getCategoryIcon(contradiction.category)} {getCategoryLabel(contradiction.category)}</span>
                    <span className={`badge badge-${contradiction.effectiveSeverity || contradiction.severity}`}>
                      {SEVERITY_LABELS[contradiction.effectiveSeverity || contradiction.severity]}
                    </span>
                  </div>
                  <h4>{contradiction.title}</h4>
                  {contradiction.description && <p>{contradiction.description.substring(0, 80)}…</p>}
                  <div className="cp-alt-votes">
                    ▲ {contradiction.confirmCount || 0}  ▼ {contradiction.disputeCount || 0}
                  </div>
                </div>
                {isLoggedIn && (
                  <div className="cp-vote-prompt">
                    <p>Which report do you believe?</p>
                    <div className="cp-vote-btns">
                      <button className="btn btn-secondary btn-sm" onClick={() => handleContradictionVote('this')}>
                        <CheckCircle2 size={14} /> This report
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={() => handleContradictionVote('other')}>
                        <XCircle size={14} /> The other one
                      </button>
                    </div>
                    <div className="cp-vote-btns">
                      <button className="btn btn-ghost btn-sm" onClick={() => handleContradictionVote('this', true)} disabled={hereNowClaiming}>
                        <Navigation size={14} /> Here: this
                      </button>
                      <button className="btn btn-ghost btn-sm" onClick={() => handleContradictionVote('other', true)} disabled={hereNowClaiming}>
                        <Navigation size={14} /> Here: other
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ─── Resolution ─── */}
            {incident.status === 'resolved' && (
              <div className="resolution-card">
                <h3>✅ Resolved</h3>
                {incident.resolutionTimeHours && <p>Resolved in {Math.round(incident.resolutionTimeHours)} hours</p>}
                {incident.resolutionProof?.note && <p>{incident.resolutionProof.note}</p>}
                {isLoggedIn && incident.status === 'resolved' && (
                  <button className="btn btn-primary btn-sm" onClick={handleVerify} style={{ marginTop: '0.6rem' }}>
                    <CheckCircle2 size={14} /> Confirm resolution is real
                  </button>
                )}
              </div>
            )}

            {incident.status === 'verified' && (
              <div className="resolution-card verified">
                <h3>✅ Verified by community</h3>
                <p>This resolution has been confirmed by citizens.</p>
              </div>
            )}

            {/* Resolve button for poster/authority */}
            {canResolve && !['resolved', 'verified', 'closed'].includes(incident.status) && (
              <div className="resolve-section">
                {!showResolve ? (
                  <button className="btn btn-primary" onClick={() => setShowResolve(true)}>Mark as resolved</button>
                ) : (
                  <div className="resolve-form">
                    <textarea placeholder="Resolution note (what was done?)" value={resolvingNote}
                      onChange={(e) => setResolvingNote(e.target.value)} rows={2} maxLength={500} />
                    <div className="file-input-wrapper">
                      <label>Upload Resolution Proof Photo (Required)</label>
                      <input type="file" accept="image/*" onChange={(e) => setResolvingProofPhoto(e.target.files[0])} />
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button className="btn btn-primary btn-sm" onClick={handleResolve} disabled={!resolvingProofPhoto}>Submit resolution</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setShowResolve(false)}>Cancel</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ─── Workflow Panel (NGO/Authority) ─── */}
            {isWorkflowUser && !['resolved', 'verified', 'closed'].includes(incident.status) && (
              <div className="workflow-panel" style={{ marginTop: '1.5rem', padding: '1rem', background: 'var(--bg-elevated)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Navigation size={16} /> Official Workflow Actions
                </h3>
                
                {!workflowAction ? (
                  <div className="workflow-buttons" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {incident.status === 'reported' && (
                      <button className="btn btn-primary btn-sm" onClick={() => handleWorkflowAction('review')}>Take Under Review</button>
                    )}
                    
                    {['under_review', 'dispatched'].includes(incident.status) && ['ngo', 'admin'].includes(user?.role) && (
                      <button className="btn btn-secondary btn-sm" onClick={() => setWorkflowAction('escalate')}>Escalate to Authority</button>
                    )}
                    
                    {incident.status === 'under_review' && ['ngo', 'admin'].includes(user?.role) && (
                      <button className="btn btn-secondary btn-sm" onClick={() => setWorkflowAction('dispatch')}>Dispatch Volunteer</button>
                    )}
                    
                    {incident.status === 'escalated' && ['authority', 'admin'].includes(user?.role) && (
                      <button className="btn btn-primary btn-sm" onClick={() => setWorkflowAction('accept')}>Accept Escalation</button>
                    )}
                    
                    {['under_review', 'dispatched', 'in_progress', 'escalated'].includes(incident.status) && (
                      <button className="btn btn-secondary btn-sm" onClick={() => setWorkflowAction('field-report')}>Add Field Report</button>
                    )}
                    
                    <button className="btn btn-ghost btn-sm" onClick={() => setWorkflowAction('close')} style={{ color: 'var(--danger)' }}>Close without action</button>
                  </div>
                ) : (
                  <div className="workflow-form" style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                    
                    {workflowAction === 'dispatch' && (
                      <>
                        <input type="text" placeholder="Volunteer Name" value={workflowInputs.name} onChange={(e) => setWorkflowInputs({...workflowInputs, name: e.target.value})} />
                      </>
                    )}
                    
                    {workflowAction === 'escalate' && (
                      <>
                        <select value={workflowInputs.department} onChange={(e) => setWorkflowInputs({...workflowInputs, department: e.target.value})}>
                          <option value="">Select Department</option>
                          {DEPARTMENTS.map(d => <option key={d} value={d}>{d.replace('_', ' ').toUpperCase()}</option>)}
                        </select>
                        <textarea placeholder="Escalation Note" value={workflowInputs.note} onChange={(e) => setWorkflowInputs({...workflowInputs, note: e.target.value})} rows={2} />
                      </>
                    )}
                    
                    {workflowAction === 'accept' && (
                      <>
                        <input type="text" placeholder="Officer Name (optional)" value={workflowInputs.name} onChange={(e) => setWorkflowInputs({...workflowInputs, name: e.target.value})} />
                      </>
                    )}
                    
                    {workflowAction === 'field-report' && (
                      <>
                        <textarea placeholder="Field Report Note" value={workflowInputs.note} onChange={(e) => setWorkflowInputs({...workflowInputs, note: e.target.value})} rows={3} />
                      </>
                    )}
                    
                    {workflowAction === 'close' && (
                      <>
                        <textarea placeholder="Reason for closing (e.g. invalid, duplicate)" value={workflowInputs.note} onChange={(e) => setWorkflowInputs({...workflowInputs, note: e.target.value})} rows={2} />
                      </>
                    )}
                    
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button className="btn btn-primary btn-sm" disabled={workflowLoading} onClick={() => handleWorkflowAction(workflowAction)}>
                        {workflowLoading ? 'Processing...' : 'Submit'}
                      </button>
                      <button className="btn btn-ghost btn-sm" disabled={workflowLoading} onClick={() => { setWorkflowAction(null); setWorkflowInputs({ name: '', department: '', note: '' }); }}>Cancel</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </article>
        </div>

        {/* Right Pane (Sidebar) */}
        <div className="detail-sidebar">

          {/* ─── Contact Request Notifications ─── */}
          {contactRequests.length > 0 && (
            <section className="contact-requests-section">
              <h3><AlertTriangle size={15} /> Contact Requests</h3>
              {contactRequests.filter(cr => cr.incident?._id === id).map(cr => (
                <div key={cr._id} className="cr-item">
                  <p><strong>{cr.requester?.organization?.name || cr.requester?.name}</strong> ({cr.requesterRole}) wants to contact you about this report.</p>
                  <div className="cr-actions">
                    <button className="btn btn-primary btn-sm" onClick={async () => {
                      await api.respondContact(cr._id, 'approve');
                      setContactRequests(prev => prev.filter(r => r._id !== cr._id));
                    }}>Allow contact</button>
                    <button className="btn btn-ghost btn-sm" onClick={async () => {
                      await api.respondContact(cr._id, 'decline');
                      setContactRequests(prev => prev.filter(r => r._id !== cr._id));
                    }}>Decline</button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* ─── Status Timeline ─── */}
          {timeline.length > 0 && (
            <section className="timeline-section">
              <h2 className="timeline-title"><FileText size={16} /> Status Timeline</h2>
              <div className="timeline-list">
                {timeline.map((t, i) => (
                  <div key={i} className={`tl-item ${t.isFieldReport ? 'field-report' : ''}`}>
                    <div className="tl-dot" />
                    <div className="tl-content">
                      <div className="tl-header">
                        <span className="tl-status">{STATUS_LABELS[t.toStatus] || t.toStatus}</span>
                        <span className="tl-time">{timeAgo(t.createdAt)}</span>
                      </div>
                      {t.note && <p className="tl-note">{t.note}</p>}
                      <span className="tl-by">
                        {t.isFieldReport ? '📋 Field Report' : ''} by {t.changedBy?.organization?.name || t.changedBy?.name || 'System'}
                        {t.changedBy?.role && <span className="tl-role"> · {t.changedBy.role}</span>}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Closed reason */}
          {incident.status === 'closed' && incident.closedReason && (
            <div className="resolution-card" style={{ marginTop: '0.8rem' }}>
              <h3>🔒 Closed</h3>
              <p>{incident.closedReason}</p>
            </div>
          )}

          {/* Comments */}
          <section className="comments-section">
            <h2 className="comments-title"><MessageCircle size={18} /> Comments ({incident.commentCount || 0})</h2>

            {isLoggedIn && (
              <form className="comment-form" onSubmit={handleComment}>
                <input type="text" placeholder="Add a comment..." value={commentText}
                  onChange={(e) => setCommentText(e.target.value)} maxLength={500} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={!commentText.trim()}>
                  <Send size={14} />
                </button>
              </form>
            )}

            <div className="comments-list stagger">
              {comments.map((c) => (
                <div key={c._id} className={`comment-item ${c.isOfficial ? 'official' : ''}`}>
                  <div className="comment-header">
                    <span className="comment-author">{c.user?.name || 'Citizen'}</span>
                    {c.user?.karma?.tier && <span className="comment-tier">{c.user.karma.tier.replace('_', ' ')}</span>}
                    {c.isOfficial && <span className="badge" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>Official</span>}
                    <span className="comment-time">{timeAgo(c.createdAt)}</span>
                  </div>
                  <p className="comment-text">{c.text}</p>
                </div>
              ))}
              {comments.length === 0 && <p className="no-comments">No comments yet. Be the first to weigh in.</p>}
            </div>
          </section>

        </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}

