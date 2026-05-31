import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { Bell, Check, CheckCheck, AlertTriangle, MessageSquare, Shield, Star, Clock } from 'lucide-react';
import './Notifications.css';

const ICON_MAP = {
  new_incident: <AlertTriangle size={18} />,
  status_update: <Clock size={18} />,
  escalation: <Shield size={18} />,
  resolution: <Check size={18} />,
  field_report: <MessageSquare size={18} />,
  comment: <MessageSquare size={18} />,
  karma_award: <Star size={18} />,
  access_approved: <Shield size={18} />,
  sla_breach: <AlertTriangle size={18} />,
  system: <Bell size={18} />,
};

export default function Notifications() {
  const { isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    if (!isLoggedIn) return;
    loadNotifications();
  }, [isLoggedIn, page]);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const data = await api.getNotifications({ page, limit: 30 });
      if (page === 1) {
        setNotifications(data.notifications || []);
      } else {
        setNotifications(prev => [...prev, ...(data.notifications || [])]);
      }
      setHasMore(page < (data.pagination?.pages || 1));
    } catch (err) {
      console.warn('Failed to load notifications', err);
    } finally {
      setLoading(false);
    }
  };

  const handleClick = async (notif) => {
    if (!notif.isRead) {
      try {
        await api.markNotificationRead(notif._id);
        setNotifications(prev => prev.map(n => n._id === notif._id ? { ...n, isRead: true } : n));
      } catch { }
    }
    if (notif.data?.incidentId) {
      navigate(`/incident/${notif.data.incidentId}`);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch { }
  };

  const timeAgo = (date) => {
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  const unreadCount = notifications.filter(n => !n.isRead).length;

  if (!isLoggedIn) return <div className="notif-page"><p>Please log in to view notifications.</p></div>;

  return (
    <div className="notif-page">
      <header className="notif-header">
        <div className="notif-header-left">
          <Bell size={22} />
          <h1>Notifications</h1>
          {unreadCount > 0 && <span className="unread-badge">{unreadCount} unread</span>}
        </div>
        {unreadCount > 0 && (
          <button className="mark-all-btn" onClick={handleMarkAllRead}>
            <CheckCheck size={16} /> Mark all read
          </button>
        )}
      </header>

      {notifications.length === 0 && !loading ? (
        <div className="notif-empty">
          <Bell size={40} />
          <p>No notifications yet</p>
          <span>You&apos;ll be notified about incidents you follow and activity in your area.</span>
        </div>
      ) : (
        <div className="notif-list">
          {notifications.map(notif => (
            <button
              key={notif._id}
              className={`notif-item ${notif.isRead ? '' : 'unread'}`}
              onClick={() => handleClick(notif)}
            >
              <div className={`notif-icon ${notif.type}`}>
                {ICON_MAP[notif.type] || <Bell size={18} />}
              </div>
              <div className="notif-content">
                <strong className="notif-title">{notif.title}</strong>
                {notif.body && <p className="notif-body">{notif.body}</p>}
                <span className="notif-time">{timeAgo(notif.createdAt)}</span>
              </div>
              {!notif.isRead && <div className="notif-dot" />}
            </button>
          ))}
        </div>
      )}

      {hasMore && (
        <button className="load-more-btn" onClick={() => setPage(p => p + 1)} disabled={loading}>
          {loading ? 'Loading...' : 'Load more'}
        </button>
      )}
    </div>
  );
}
