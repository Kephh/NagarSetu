import { useState, useEffect } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import IncidentCard from '../components/IncidentCard';
import { ClipboardList, FileText } from 'lucide-react';
import './Worklist.css';

export default function Worklist() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('requests'); // 'requests' or 'worklist'
  const [subTab, setSubTab] = useState('active'); // 'active' or 'history'
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);

  // Check if user is official
  const isOfficial = ['ngo', 'authority', 'admin'].includes(user?.role);

  // Default to worklist tab if official
  useEffect(() => {
    if (isOfficial) setActiveTab('worklist');
  }, [isOfficial]);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        if (activeTab === 'requests') {
          const data = await api.getMyPosts({ view: subTab, page: 1 });
          setIncidents(data.posts || []);
        } else if (activeTab === 'worklist' && isOfficial) {
          const data = await api.workflowQueue({ view: subTab, limit: 50 });
          setIncidents(data.incidents || []);
        }
      } catch (err) {
        console.error('Error fetching worklist data:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [activeTab, subTab, isOfficial]);

  return (
    <div className="worklist-page container animate-fade">
      <header className="worklist-header">
        <h1 className="page-title">My Requests & Worklist</h1>
        <p className="page-subtitle">Track your reported issues and pending tasks.</p>
      </header>

      <div className="worklist-tabs">
        <button
          className={`tab-btn ${activeTab === 'requests' ? 'active' : ''}`}
          onClick={() => { setActiveTab('requests'); setSubTab('active'); }}
        >
          <FileText size={18} /> My Requests
        </button>
        {isOfficial && (
          <button
            className={`tab-btn ${activeTab === 'worklist' ? 'active' : ''}`}
            onClick={() => { setActiveTab('worklist'); setSubTab('active'); }}
          >
            <ClipboardList size={18} /> My Worklist
          </button>
        )}
      </div>

      <div className="worklist-subtabs">
        <button
          className={`subtab-btn ${subTab === 'active' ? 'active' : ''}`}
          onClick={() => setSubTab('active')}
        >
          Active
        </button>
        <button
          className={`subtab-btn ${subTab === 'history' ? 'active' : ''}`}
          onClick={() => setSubTab('history')}
        >
          History
        </button>
      </div>

      <div className="worklist-content">
        {loading ? (
          <div className="loading-center"><div className="spinner" /></div>
        ) : incidents.length > 0 ? (
          <div className="feed-grid stagger">
            {incidents.map((inc, i) => (
              <IncidentCard key={inc._id} incident={inc} style={{ animationDelay: `${(i % 8) * 0.05}s` }} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <h3>No incidents found</h3>
            <p>
              {activeTab === 'requests'
                ? "You haven't reported any issues yet."
                : "You have no pending tasks in your worklist."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
