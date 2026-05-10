import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';
import IncidentCard from '../components/IncidentCard';
import Footer from '../components/Footer';
import { getCategoryLabel } from '../utils';
import { MapPin, BarChart3, Clock, AlertTriangle } from 'lucide-react';
import './AreaPage.css';

export default function AreaPage() {
  const { name } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await api.getArea(decodeURIComponent(name));
        setData(res);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    }
    load();
  }, [name]);

  if (loading) return <div className="loading-center"><div className="spinner" /></div>;
  if (!data) return <div className="empty-state"><h3>Area not found</h3></div>;

  return (
    <div className="area-page container animate-fade">
      <header className="area-header">
        <h1><MapPin size={24} /> {data.areaName}</h1>
        <p>{data.totalActive} active incidents · {data.totalAll} total</p>
      </header>

      <div className="area-stats">
        {data.avgResolutionTimeHours && (
          <div className="area-stat-card">
            <Clock size={18} />
            <span className="as-value">{Math.round(data.avgResolutionTimeHours)}h</span>
            <span className="as-label">Avg Resolution</span>
          </div>
        )}
        {data.longestUnresolved && (
          <div className="area-stat-card warning">
            <AlertTriangle size={18} />
            <span className="as-value">{data.longestUnresolved.daysPending}d</span>
            <span className="as-label">Longest Pending</span>
          </div>
        )}
        <div className="area-stat-card">
          <BarChart3 size={18} />
          <span className="as-value">{Object.keys(data.categoryBreakdown).length}</span>
          <span className="as-label">Categories</span>
        </div>
      </div>

      {Object.keys(data.categoryBreakdown).length > 0 && (
        <div className="area-breakdown">
          <h3>Category Breakdown</h3>
          <div className="breakdown-bars">
            {Object.entries(data.categoryBreakdown).sort((a, b) => b[1] - a[1]).map(([cat, count]) => (
              <div key={cat} className="breakdown-row">
                <span className="br-label">{getCategoryLabel(cat)}</span>
                <div className="br-bar-wrapper">
                  <div className="br-bar" style={{ width: `${(count / data.totalActive) * 100}%` }} />
                </div>
                <span className="br-count">{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <section className="area-incidents">
        <h2>Active Incidents</h2>
        <div className="feed-grid stagger">
          {data.activeIncidents?.map((inc, i) => (
            <IncidentCard key={inc._id} incident={inc} style={{ animationDelay: `${i * 0.05}s` }} />
          ))}
        </div>
        {(!data.activeIncidents || data.activeIncidents.length === 0) && (
          <div className="empty-state"><h3>No active incidents</h3><p>This area is clear!</p></div>
        )}
      </section>

      {data.recentResolutions?.length > 0 && (
        <section className="area-resolved">
          <h2>✅ Recently Resolved</h2>
          <div className="resolved-list">
            {data.recentResolutions.map((r) => (
              <div key={r._id} className="resolved-item">
                <span className="ri-title">{r.title}</span>
                {r.resolutionTimeHours && <span className="ri-time">Resolved in {Math.round(r.resolutionTimeHours)}h</span>}
              </div>
            ))}
          </div>
        </section>
      )}

      <Footer />
    </div>
  );
}
