import { useNavigate } from 'react-router-dom';
import { ChevronUp, ChevronDown, MessageCircle, Share2, Eye, MapPin, Clock, Zap, Lock, Info } from 'lucide-react';
import { getCategoryIcon, getCategoryLabel, SEVERITY_LABELS, timeAgo, shareToWhatsApp } from '../utils';
import { api, UPLOAD_URL } from '../api';
import { useAuth } from '../context/AuthContext';
import { useState } from 'react';
import './IncidentCard.css';

export default function IncidentCard({ incident, style }) {
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();
  const [confirms, setConfirms] = useState(incident.confirmCount || 0);
  const [disputes, setDisputes] = useState(incident.disputeCount || 0);
  const [voted, setVoted] = useState(incident.userVote || null);
  const [voteAnimating, setVoteAnimating] = useState(null);
  const [showContradictionInfo, setShowContradictionInfo] = useState(false);
  const [showDuplicateInfo, setShowDuplicateInfo] = useState(false);

  const sev = incident.effectiveSeverity || incident.severity;

  const clampTitle = (title) => {
    const words = title.split(' ');
    return words.length > 4 ? words.slice(0, 4).join(' ') + '...' : title;
  };

  const handleVote = async (type, e) => {
    e.stopPropagation();
    if (!isLoggedIn) { navigate('/login'); return; }
    try {
      setVoteAnimating(type);
      const data = await api.vote(incident._id, type);
      setConfirms(data.confirmCount);
      setDisputes(data.disputeCount);
      setVoted(type);
      setTimeout(() => setVoteAnimating(null), 400);
    } catch (err) {
      console.error(err);
      setVoteAnimating(null);
    }
  };

  return (
    <article className="incident-card card" style={style} onClick={() => navigate(`/incident/${incident._id}`)}>
      <div className="ic-header">
        <div className="ic-meta">
          <span className="ic-category">{getCategoryIcon(incident.category)} {getCategoryLabel(incident.category)}</span>
          <span className={`badge badge-${sev}`}>{SEVERITY_LABELS[sev]}</span>
          {incident.isUrgent && <span className="badge badge-urgent">🚨 Urgent</span>}
        </div>
        <span className="ic-time"><Clock size={12} /> {timeAgo(incident.createdAt)}</span>
      </div>

      <div className="ic-title-row">
        <h3 className="ic-title">{clampTitle(incident.title)}</h3>
        <div className="ic-title-alerts">
          {incident.hasContradiction && (
            <div className="ic-info-compact ic-contradiction-compact" onClick={(e) => e.stopPropagation()} onMouseEnter={() => setShowContradictionInfo(true)} onMouseLeave={() => setShowContradictionInfo(false)}>
              <button className="ic-info-btn" onClick={(e) => { e.stopPropagation(); navigate(`/incident/${incident.contradictingIncident || incident._id}?contradiction=true`); }} aria-label="View alternative report">
                <Info size={16} />
              </button>
              {showContradictionInfo && (
                <div className="ic-tooltip">Alternative report exists for this area</div>
              )}
            </div>
          )}
          {incident.isDuplicate && (
            <div className="ic-info-compact ic-duplicate-compact" onClick={(e) => e.stopPropagation()} onMouseEnter={() => setShowDuplicateInfo(true)} onMouseLeave={() => setShowDuplicateInfo(false)}>
              <button className="ic-info-btn" onClick={(e) => { e.stopPropagation(); navigate(`/incident/${incident.duplicateOf}`); }} aria-label="View original report">
                <Info size={16} />
              </button>
              {showDuplicateInfo && (
                <div className="ic-tooltip">Potential duplicate of an existing report</div>
              )}
            </div>
          )}
        </div>
      </div>

      <p className="ic-desc">{incident.description ? incident.description.substring(0, 120) + (incident.description.length > 120 ? '...' : '') : ''}</p>

      {incident.photo ? (
        <div className="ic-photo" style={{ position: 'relative' }}>
          {incident.photo.restricted ? (
            <div className="restricted-media-placeholder card-placeholder">
              <Lock size={20} />
              <span>Evidence Locker</span>
            </div>
          ) : (
            <img src={`${UPLOAD_URL}${incident.photo.url}`} alt="" loading="lazy" />
          )}
          {incident.video && !incident.photo.restricted && (
            <div style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,0.6)', color: 'white', padding: '4px 8px', borderRadius: '4px', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span className="video-icon">🎥 Video</span>
            </div>
          )}
        </div>
      ) : incident.video ? (
        <div className="ic-photo" style={{ background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
           <div style={{ color: 'white', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
             🎥 <span>Video Available</span>
           </div>
        </div>
      ) : (
        <div className="ic-photo">
          <img src={`${UPLOAD_URL}/uploads/default.png`} alt="Default Preview" loading="lazy" style={{opacity: 0.8}} />
        </div>
      )}

      <div className="ic-location">
        <MapPin size={13} />
        <span>{incident.areaName}</span>
      </div>

      <div className="ic-footer">
        <div className="ic-votes">
          <button className={`vote-btn vote-up ${voted === 'confirm' ? 'voted' : ''} ${voteAnimating === 'confirm' ? 'animating' : ''}`}
            onClick={(e) => handleVote('confirm', e)} title="Confirm this report">
            <ChevronUp size={18} /> <span>{confirms}</span>
          </button>
          <button className={`vote-btn vote-down ${voted === 'dispute' ? 'voted' : ''} ${voteAnimating === 'dispute' ? 'animating' : ''}`}
            onClick={(e) => handleVote('dispute', e)} title="Dispute this report">
            <ChevronDown size={18} /> <span>{disputes}</span>
          </button>
        </div>

        <div className="ic-actions">
          <button className="ic-action-btn" onClick={(e) => { e.stopPropagation(); }} title="Comments">
            <MessageCircle size={15} /> <span>{incident.commentCount || 0}</span>
          </button>
          <button className="ic-action-btn" onClick={(e) => { e.stopPropagation(); shareToWhatsApp(incident); }} title="Share on WhatsApp">
            <Share2 size={15} />
          </button>
        </div>
      </div>

      {incident.verifiedByPresent > 0 && (
        <div className="ic-presence" onClick={(e) => e.stopPropagation()}>
          🟢 {incident.verifiedByPresent} verified on-site
        </div>
      )}

      {incident.postedBy && <div className="ic-posted-by">{incident.postedBy}</div>}
    </article>
  );
}
