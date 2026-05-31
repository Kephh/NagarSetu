import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../api';
import IncidentCard from '../components/IncidentCard';
import { CATEGORIES } from '../utils';
import { TrendingUp, Clock, ArrowUp } from 'lucide-react';
import './Feed.css';

export default function Feed() {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('score');
  const [total, setTotal] = useState(0);
  const [showGoTop, setShowGoTop] = useState(false);
  const filterChangeRef = useRef(false);

  const fetchFeed = useCallback(async (p = 1, cat = category, s = sort, append = false) => {
    try {
      setLoading(true);
      const params = { page: p, limit: 15, sort: s };
      if (cat) params.category = cat;
      const data = await api.getFeed(params);
      setIncidents(prev => append ? [...prev, ...data.incidents] : data.incidents);
      setTotal(data.pagination.total);
      setHasMore(p < data.pagination.pages);
    } catch (err) {
      console.error('Feed error:', err);
    } finally { setLoading(false); }
  }, [category, sort]);

  const observer = useRef();
  const lastIncidentElementRef = useCallback((node) => {
    if (loading) return;
    if (observer.current) observer.current.disconnect();
    observer.current = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && hasMore) {
        setPage(prev => {
          const next = prev + 1;
          fetchFeed(next, category, sort, true);
          return next;
        });
      }
    });
    if (node) observer.current.observe(node);
  }, [loading, hasMore, fetchFeed, category, sort]);

  useEffect(() => {
    setPage(1);
    setHasMore(true);
    fetchFeed(1, category, sort);
    if (filterChangeRef.current) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      filterChangeRef.current = false;
    }
  }, [category, sort, fetchFeed]);

  useEffect(() => {
    const handleScroll = () => setShowGoTop(window.scrollY > window.innerHeight);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const applyFilter = (nextCategory) => {
    filterChangeRef.current = true;
    setCategory(nextCategory);
  };

  const applySort = (nextSort) => {
    filterChangeRef.current = true;
    setSort(nextSort);
  };

  const goToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="feed-page container">
      <div className="feed-topbar">
        <header className="feed-header animate-fade">
          <div>
            <h1 className="feed-title">Civic Feed</h1>
            <p className="feed-subtitle">{total} active incidents reported by citizens</p>
          </div>
        </header>

        <div className="feed-controls animate-fade">
          <div className="filter-chips">
            <button className={`chip ${!category ? 'active' : ''}`} onClick={() => applyFilter('')}>All</button>
            {CATEGORIES.slice(0, 8).map(c => (
              <button key={c.value} className={`chip ${category === c.value ? 'active' : ''}`}
                onClick={() => applyFilter(c.value)}>
                {c.icon} {c.label}
              </button>
            ))}
          </div>
          <div className="sort-btns">
            <button className={`sort-btn ${sort === 'score' ? 'active' : ''}`} onClick={() => applySort('score')}>
              <TrendingUp size={14} /> Trending
            </button>
            <button className={`sort-btn ${sort === 'recent' ? 'active' : ''}`} onClick={() => applySort('recent')}>
              <Clock size={14} /> Recent
            </button>
          </div>
        </div>
      </div>

      <div className="feed-grid stagger">
        {incidents.map((inc, i) => {
          if (incidents.length === i + 1) {
            return <div ref={lastIncidentElementRef} key={inc._id}><IncidentCard incident={inc} style={{ animationDelay: `${(i % 8) * 0.05}s` }} /></div>;
          } else {
            return <IncidentCard key={inc._id} incident={inc} style={{ animationDelay: `${(i % 8) * 0.05}s` }} />;
          }
        })}
      </div>

      {loading && <div className="loading-center"><div className="spinner" /></div>}

      {!loading && incidents.length === 0 && (
        <div className="empty-state">
          <h3>No incidents found</h3>
          <p>Be the first to report a civic issue in your area.</p>
        </div>
      )}

      {hasMore && incidents.length > 0 && !loading && (
        <div className="loading-more-indicator" style={{ textAlign: 'center', padding: '1rem' }}>
          <div className="spinner" style={{ width: '20px', height: '20px' }} />
        </div>
      )}

      {showGoTop && (
        <button className="go-top-btn animate-scale" onClick={goToTop} aria-label="Go to top">
          <ArrowUp size={16} />
          <span>Top</span>
        </button>
      )}
    </div>
  );
}
