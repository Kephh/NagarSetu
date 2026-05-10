import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { KARMA_TIERS } from '../utils';
import IncidentCard from '../components/IncidentCard';
import { Zap, Award, Calendar, FileText, TrendingUp, TrendingDown, Clock, AlertTriangle, Shield, Edit2, Save, X, User as UserIcon, MapPin } from 'lucide-react';
import Footer from '../components/Footer';
import { useToast } from '../context/ToastContext';
import './Profile.css';

const KARMA_REASONS = {
  voted_correct_side: 'Voted correctly',
  voted_wrong_side: 'Voted incorrectly',
  incident_resolved: 'Your report resolved',
  contradiction_lost: 'Contradiction — wrong side',
  post_5_confirms: '5+ confirmations',
  post_10_confirms: '10+ confirmations',
  urgency_misuse: 'Urgency misuse penalty',
  inactivity_decay: 'Inactivity decay',
  resolution_verified: 'Resolution verified',
  system: 'System adjustment',
};

export default function Profile() {
  const { user, setUser } = useAuth();
  const { success, error } = useToast();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [karmaData, setKarmaData] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: user?.name || '',
    bio: user?.bio || '',
    homePincode: user?.location?.homePincode || '',
    homeArea: user?.location?.homeArea || ''
  });

  useEffect(() => {
    async function load() {
      try {
        const [postsData, kData] = await Promise.all([
          api.getMyPosts(),
          api.getKarmaHistory(),
        ]);
        setPosts(postsData.incidents || []);
        setKarmaData(kData);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    }
    load();
  }, []);

  const handleUpdate = async (e) => {
    e.preventDefault();
    setSaveLoading(true);
    try {
      const data = await api.updateProfile(formData);
      setUser({ ...user, ...data.user });
      success('Profile updated');
      setIsEditing(false);
    } catch (err) {
      error(err.message || 'Failed to update');
    } finally {
      setSaveLoading(false);
    }
  };

  if (!user) return null;

  const tier = KARMA_TIERS[user.karma?.tier] || KARMA_TIERS.new_user;
  const karmaPercent = Math.min(100, ((user.karma?.points || 0) / 1000) * 100);

  // Urgency status
  const urgencyStatus = karmaData?.urgency?.canUse;
  const urgencyMisuses = karmaData?.urgency?.misuseCount || 0;

  // Next tier info
  const allTiers = [
    { id: 'new_user', min: 0, max: 100 },
    { id: 'active', min: 101, max: 250 },
    { id: 'trusted', min: 251, max: 500 },
    { id: 'ward_champion', min: 501, max: 750 },
    { id: 'civic_guardian', min: 751, max: 1000 },
  ];
  const currentTierIdx = allTiers.findIndex(t => t.id === (user.karma?.tier || 'new_user'));
  const nextTier = allTiers[currentTierIdx + 1];
  const currentPts = user.karma?.points || 0;
  const tierProgress = nextTier ? Math.min(100, ((currentPts - allTiers[currentTierIdx].min) / (nextTier.min - allTiers[currentTierIdx].min)) * 100) : 100;

  return (
    <div className="profile-page animate-fade">
      <div className="profile-content">
        <div className="profile-card">
          {!isEditing ? (
            <button className="edit-toggle-btn" onClick={() => setIsEditing(true)}>
              <Edit2 size={16} />
            </button>
          ) : (
            <button className="edit-toggle-btn cancel" onClick={() => setIsEditing(false)}>
              <X size={16} />
            </button>
          )}

          <div className="profile-avatar" style={{ borderColor: tier.color }}>
            <span>{(user.name || 'C')[0].toUpperCase()}</span>
          </div>

          {!isEditing ? (
            <>
              <h1 className="profile-name">{user.name || 'Citizen'}</h1>
              {user.bio && <p className="profile-bio">{user.bio}</p>}
              <span className="profile-tier" style={{ color: tier.color }}><Award size={14} /> {tier.label}</span>
            </>
          ) : (
            <form className="profile-edit-inline" onSubmit={handleUpdate}>
              <div className="edit-input-group">
                <label><UserIcon size={12} /> Name</label>
                <input 
                  type="text" 
                  value={formData.name} 
                  onChange={e => setFormData({...formData, name: e.target.value})} 
                  required 
                />
              </div>
              <div className="edit-input-group">
                <label><FileText size={12} /> Bio</label>
                <textarea 
                  value={formData.bio} 
                  onChange={e => setFormData({...formData, bio: e.target.value})} 
                  maxLength={250}
                  rows={2}
                />
              </div>
              <div className="edit-row">
                <div className="edit-input-group">
                  <label><MapPin size={12} /> Pincode</label>
                  <input 
                    type="text" 
                    value={formData.homePincode} 
                    onChange={e => setFormData({...formData, homePincode: e.target.value})} 
                  />
                </div>
                <div className="edit-input-group">
                  <label><MapPin size={12} /> Area</label>
                  <input 
                    type="text" 
                    value={formData.homeArea} 
                    onChange={e => setFormData({...formData, homeArea: e.target.value})} 
                  />
                </div>
              </div>
              <button className="btn-save-inline" type="submit" disabled={saveLoading}>
                {saveLoading ? '...' : <><Save size={14} /> Save</>}
              </button>
            </form>
          )}

          {/* Tier progress */}
          <div className="karma-bar-wrapper">
            <div className="tier-progress-labels">
              <span style={{ color: tier.color }}>{tier.label}</span>
              {nextTier && <span style={{ color: KARMA_TIERS[nextTier.id]?.color || '#999' }}>
                {KARMA_TIERS[nextTier.id]?.label || nextTier.id}
              </span>}
            </div>
            <div className="karma-bar">
              <div className="karma-fill" style={{ width: `${tierProgress}%`, background: tier.color }} />
            </div>
            <span className="karma-points">
              <Zap size={13} /> {currentPts} karma
              {nextTier && <span className="karma-next"> · {nextTier.min - currentPts} to next tier</span>}
            </span>
          </div>

          <div className="profile-stats">
            <div className="stat-item">
              <FileText size={16} />
              <span className="stat-value">{user.postCount || 0}</span>
              <span className="stat-label">Posts</span>
            </div>
            <div className="stat-item">
              <Calendar size={16} />
              <span className="stat-value">{new Date(user.joinedAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</span>
              <span className="stat-label">Joined</span>
            </div>
          </div>
        </div>

        {/* ─── Urgency Status ─── */}
        <div className="profile-info-cards">
          <div className="info-card">
            <div className="info-card-header">
              <Shield size={15} /> <span>Urgency Toggle</span>
            </div>
            {urgencyStatus?.allowed ? (
              <span className="info-status good">Available</span>
            ) : urgencyStatus?.reason === 'restricted' ? (
              <span className="info-status bad">
                <AlertTriangle size={13} /> Restricted until {new Date(urgencyStatus.until).toLocaleDateString()}
              </span>
            ) : urgencyStatus?.reason === 'cooldown' ? (
              <span className="info-status warn">
                <Clock size={13} /> Cooldown until {new Date(urgencyStatus.until).toLocaleTimeString()}
              </span>
            ) : (
              <span className="info-status good">Available</span>
            )}
            {urgencyMisuses > 0 && (
              <span className="info-misuse">{urgencyMisuses}/3 misuses ({urgencyMisuses >= 3 ? '30-day restriction active' : `${3 - urgencyMisuses} remaining`})</span>
            )}
          </div>
        </div>

        {/* ─── Karma History ─── */}
        <section className="karma-history-section">
          <button className="karma-history-toggle" onClick={() => setShowHistory(!showHistory)}>
            <h2><Zap size={16} /> Karma History</h2>
            <span>{showHistory ? '▲' : '▼'}</span>
          </button>
          {showHistory && karmaData?.history && (
            <div className="karma-history-list stagger">
              {karmaData.history.length > 0 ? karmaData.history.map((h, i) => (
                <div key={i} className={`kh-item ${h.amount >= 0 ? 'positive' : 'negative'}`}>
                  <div className="kh-icon">
                    {h.amount >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                  </div>
                  <div className="kh-details">
                    <span className="kh-reason">{KARMA_REASONS[h.reason] || h.reason}</span>
                    <span className="kh-time">{new Date(h.createdAt).toLocaleDateString()}</span>
                  </div>
                  <span className={`kh-amount ${h.amount >= 0 ? 'pos' : 'neg'}`}>
                    {h.amount >= 0 ? '+' : ''}{h.amount}
                  </span>
                </div>
              )) : (
                <p className="kh-empty">No karma changes yet. Start by posting or voting!</p>
              )}
            </div>
          )}
        </section>

        <section className="profile-posts">
          <h2>My Reports</h2>
          {loading ? (
            <div className="loading-center"><div className="spinner" /></div>
          ) : posts.length > 0 ? (
            <div className="feed-grid stagger">
              {posts.map((p, i) => <IncidentCard key={p._id} incident={p} style={{ animationDelay: `${i * 0.05}s` }} />)}
            </div>
          ) : (
            <div className="empty-state"><h3>No reports yet</h3><p>Start reporting civic issues in your area.</p></div>
          )}
        </section>
      </div>

      <Footer />
    </div>
  );
}

