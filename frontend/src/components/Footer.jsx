import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './Footer.css';

export default function Footer() {
  const { user } = useAuth();
  const isOfficial = user && (user.role === 'ngo' || user.role === 'authority' || user.role === 'admin');

  return (
    <footer className="app-footer">
      <div className="footer-content">
        <div className="footer-section">
          <h4>About nagarsathi</h4>
          <p>A civic engagement platform connecting citizens with authorities to resolve civic issues efficiently.</p>
        </div>
        <div className="footer-section">
          <h4>Quick Links</h4>
          <ul>
            <li><Link to="/">Home</Link></li>
            <li><Link to="/map">Map View</Link></li>
            <li><Link to="/about">About</Link></li>
            {user ? (
              <li><Link to="/profile">My Profile</Link></li>
            ) : (
              <li><Link to="/login">Log In</Link></li>
            )}
            {isOfficial && (
              <li><Link to="/dashboard">Dashboard</Link></li>
            )}
          </ul>
        </div>
        <div className="footer-section">
          <h4>Support</h4>
          <ul>
            <li><Link to="/request-access">Request Access</Link></li>
            <li><Link to="/about">How It Works</Link></li>
          </ul>
        </div>
      </div>
      <div className="footer-bottom">
        <p>&copy; 2026 nagarsathi. All rights reserved.</p>
      </div>
    </footer>
  );
}

