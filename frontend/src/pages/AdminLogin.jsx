import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../api';
import { Shield, Lock, Phone, ArrowRight, ArrowLeft } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import './AdminLogin.css';

const AdminLogin = () => {
  const { setUser } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();
  
  const [formData, setFormData] = useState({
    phone: '+919999999999',
    password: ''
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await api.adminLogin(formData);
      setUser(data.user);
      localStorage.setItem('nagarsathi_token', data.accessToken);
      success('Welcome back, Admin!');
      navigate('/dashboard');
    } catch (err) {
      error(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login-container">
      <div className="admin-login-card card">
        <header>
          <div className="shield-icon"><Shield size={40} /></div>
          <h1>System Admin Login</h1>
          <p>Restricted area. Please enter your credentials.</p>
        </header>

        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label><Phone size={16} /> Admin Phone</label>
            <input 
              type="tel" 
              value={formData.phone} 
              onChange={e => setFormData({...formData, phone: e.target.value})}
              required
            />
          </div>

          <div className="input-group">
            <label><Lock size={16} /> Admin Password</label>
            <input 
              type="password" 
              value={formData.password} 
              onChange={e => setFormData({...formData, password: e.target.value})}
              placeholder="••••••••"
              required
            />
          </div>

          <button type="submit" className="btn-admin-login" disabled={loading}>
            {loading ? 'Authenticating...' : <><Lock size={18} /> Secure Login <ArrowRight size={18} /></>}
          </button>
        </form>

        <footer>
          <Link to="/login" className="back-link"><ArrowLeft size={16} /> Regular Login</Link>
        </footer>
      </div>
    </div>
  );
};

export default AdminLogin;
