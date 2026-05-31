import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useState, useRef, useEffect } from 'react';
import { MapPin, Plus, User, LogOut, Search, Sun, Moon, LayoutDashboard, Home, Flame, Info, ClipboardList, Users, Settings, Shield, Bell, Eye } from 'lucide-react';
import { api } from '../api';
import './Navbar.css';

export default function Navbar() {
  const { isLoggedIn, user, logout } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const searchRef = useRef(null);
  const debounceRef = useRef(null);
  const [unreadCount, setUnreadCount] = useState(0);

  // Fetch unread notification count
  useEffect(() => {
    if (!isLoggedIn) return;
    api.getUnreadCount().then(data => setUnreadCount(data.count || 0)).catch(() => {});
  }, [isLoggedIn, location]);

  useEffect(() => { setSearchOpen(false); }, [location]);

  useEffect(() => {
    function handleClick(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false); setSearchResults([]);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleSearch = (val) => {
    setSearchQuery(val);
    clearTimeout(debounceRef.current);
    if (val.length < 2) { setSearchResults([]); return; }
    debounceRef.current = setTimeout(async () => {
      try {
        const data = await api.searchAreas(val);
        setSearchResults(data.results?.slice(0, 6) || []);
      } catch { setSearchResults([]); }
    }, 300);
  };

  const isActive = (path) => location.pathname === path;

  // Search Input Component to reuse
  const SearchComponent = ({ mobile }) => (
    <div className={`search-area ${mobile ? 'search-mobile' : ''}`} ref={!mobile ? searchRef : null}>
      <button className="icon-btn" onClick={() => setSearchOpen(!searchOpen)} aria-label="Search">
        <Search size={18} />
      </button>
      {searchOpen && (
        <div className="search-drop animate-scale">
          <input type="text" placeholder="Search area, pincode…" value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)} autoFocus />
          {searchResults.length > 0 && (
            <ul className="search-list">
              {searchResults.map((r) => (
                <li key={r._id}>
                  <button onClick={() => { navigate(`/incident/${r._id}`); setSearchOpen(false); setSearchQuery(''); setSearchResults([]); }}>
                    <span className="sl-title">{r.title}</span>
                    <span className="sl-area">{r.areaName}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* ─── DESKTOP SIDEBAR ─── */}
      <aside className="sidebar">
        <Link to="/" className="brand">
          <span className="brand-mark">नS</span>
          <span className="brand-name">NagarSetu</span>
        </Link>

        <nav className="sb-nav">
          <Link to="/" className={`sb-link ${isActive('/') ? 'active' : ''}`}>
            <Home size={20} />
            <span>Feed</span>
          </Link>
          <Link to="/map" className={`sb-link ${isActive('/map') ? 'active' : ''}`}>
            <MapPin size={20} />
            <span>Map</span>
          </Link>
          {isLoggedIn && (
            <>
              <Link to="/worklist" className={`sb-link ${isActive('/worklist') ? 'active' : ''}`}>
                <ClipboardList size={20} />
                <span>Worklist</span>
              </Link>
              <Link to="/following" className={`sb-link ${isActive('/following') ? 'active' : ''}`}>
                <Eye size={20} />
                <span>Following</span>
              </Link>
              <Link to="/groups" className={`sb-link ${isActive('/groups') ? 'active' : ''}`}>
                <Users size={20} />
                <span>My Groups</span>
              </Link>
              <Link to="/profile" className={`sb-link ${isActive('/profile') ? 'active' : ''}`}>
                <Settings size={20} />
                <span>My Profile</span>
              </Link>
            </>
          )}
          {isLoggedIn && ['ngo', 'authority', 'admin'].includes(user?.role) && (
            <Link to="/dashboard" className={`sb-link ${isActive('/dashboard') ? 'active' : ''}`}>
              <LayoutDashboard size={20} />
              <span>Dashboard</span>
            </Link>
          )}
          {user?.activeGroupId && (
            <div className="active-context-indicator">
              <Shield size={14} /> Official Mode: {user.role?.toUpperCase()}
            </div>
          )}
        </nav>

        <div className="sb-bottom">
          <div className="sb-top-actions">
            <SearchComponent />
            {isLoggedIn && (
              <Link to="/notifications" className="sb-icon-btn notification-btn" aria-label="Notifications" title="Notifications">
                <Bell size={18} />
                {unreadCount > 0 && <span className="notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
              </Link>
            )}
            <Link to="/about" className="sb-icon-btn" aria-label="About NagarSetu" title="About NagarSetu">
              <Info size={18} />
            </Link>
          </div>
          
          <button className="sb-icon-btn" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>

          {isLoggedIn ? (
            <div className="sb-user">
              <div className="sb-user-info">
                <button className="avatar-btn" onClick={() => navigate('/profile')}>
                  {(user?.name || 'C')[0].toUpperCase()}
                </button>
                <div className="sb-user-text">
                  <strong>{user?.name || 'Citizen'}</strong>
                  <span>⚡ {user?.karma?.points || 0}</span>
                </div>
              </div>
              <button className="sb-icon-btn text-danger" onClick={logout} aria-label="Log out">
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <Link to="/login" className="btn btn-secondary btn-sm" style={{width: '100%'}}>Log in</Link>
          )}

          {isLoggedIn && (
            <Link to="/post" className="btn btn-primary sb-post-btn">
              <Plus size={16} strokeWidth={2.5} />
              <span>Report Incident</span>
            </Link>
          )}
        </div>
      </aside>

      {/* ─── MOBILE TOP HEADER ─── */}
      <header className="mobile-header">
        <Link to="/" className="brand">
          <span className="brand-mark">नS</span>
          <span className="brand-name">NagarSetu</span>
        </Link>
        <div className="mh-actions">
          <SearchComponent mobile />
          {isLoggedIn && (
            <Link to="/notifications" className="icon-btn notification-btn" aria-label="Notifications">
              <Bell size={18} />
              {unreadCount > 0 && <span className="notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </Link>
          )}
          <Link to="/about" className="icon-btn" aria-label="About NagarSetu" title="About NagarSetu">
            <Info size={18} />
          </Link>
          <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </div>
      </header>

      {/* ─── MOBILE BOTTOM NAV ─── */}
      <nav className="mobile-bottom-nav">
        <Link to="/" className={`mb-link ${isActive('/') ? 'active' : ''}`}>
          <Home size={22} />
          <span>Feed</span>
        </Link>
        <Link to="/map" className={`mb-link ${isActive('/map') ? 'active' : ''}`}>
          <MapPin size={22} />
          <span>Map</span>
        </Link>
        
        {user && (
          <>
            <NavLink to="/worklist" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <ClipboardList size={24} />
              <span>Worklist</span>
            </NavLink>
            <NavLink to="/groups" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Users size={24} />
              <span>Groups</span>
            </NavLink>
            <NavLink to="/profile" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <User size={24} />
              <span>Profile</span>
            </NavLink>
          </>
        )}
        
        {isLoggedIn ? (
          <Link to="/post" className="mb-post-btn">
            <div className="mb-post-inner">
              <Plus size={24} strokeWidth={2.5} color="#fff" />
            </div>
          </Link>
        ) : (
          <Link to="/login" className="mb-link">
            <Plus size={22} />
            <span>Post</span>
          </Link>
        )}

        {isLoggedIn && ['ngo', 'authority', 'admin'].includes(user?.role) && (
          <Link to="/dashboard" className={`mb-link ${isActive('/dashboard') ? 'active' : ''}`}>
            <LayoutDashboard size={22} />
            <span>Dashboard</span>
          </Link>
        )}

        {isLoggedIn ? (
          <Link to="/profile" className={`mb-link ${isActive('/profile') ? 'active' : ''}`}>
            <User size={22} />
            <span>Profile</span>
          </Link>
        ) : (
          <Link to="/login" className="mb-link">
            <User size={22} />
            <span>Login</span>
          </Link>
        )}
      </nav>
    </>
  );
}
