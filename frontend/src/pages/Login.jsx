import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api, setToken, setUser } from '../api';
import Footer from '../components/Footer';
import { Phone, ArrowRight, Shield, MapPin } from 'lucide-react';
import './Login.css';

export default function Login() {
  const [step, setStep] = useState('phone'); // phone | otp | profile
  const [phone, setPhone] = useState('+91');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [devOtp, setDevOtp] = useState('');
  const { login, setUser: setAuthUser } = useAuth();
  const navigate = useNavigate();

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\+91[6-9]\d{9}$/.test(phone)) { setError('Enter valid Indian number (+91XXXXXXXXXX)'); return; }
    setLoading(true);
    try {
      const data = await api.sendOtp(phone);
      if (data.otp) setDevOtp(data.otp); // Dev mode only
      setStep('otp');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    if (otp.length !== 6) { setError('Enter 6-digit OTP'); return; }
    setLoading(true);
    try {
      const data = await login(phone, otp);
      if (data.user.isNewUser) { setStep('profile'); }
      else { navigate('/'); }
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const handleProfile = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setError('Enter your name'); return; }
    setLoading(true);
    try {
      const data = await api.updateProfile({ name: name.trim() });
      setAuthUser(data.user);
      navigate('/');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="login-page">
      <div className="login-card animate-scale">
        <div className="login-header">
          <div className="login-logo">
            <MapPin size={28} />
          </div>
          <h1>nagarsathi</h1>
          <p>Your civic voice, amplified</p>
        </div>

        {error && <div className="login-error animate-fade">{error}</div>}

        {step === 'phone' && (
          <form onSubmit={handleSendOtp} className="login-form">
            <label className="form-label">
              <Phone size={16} />
              Phone Number
            </label>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
              placeholder="+91XXXXXXXXXX" maxLength={13} autoFocus />
            <button type="submit" className="btn btn-primary login-btn" disabled={loading}>
              {loading ? <div className="spinner" style={{width:18,height:18}} /> : <>Send OTP <ArrowRight size={16} /></>}
            </button>
            <p className="login-note"><Shield size={13} /> Your number is only used for verification</p>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="login-form">
            <label className="form-label">Enter 6-digit OTP</label>
            <input type="text" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').substring(0, 6))}
              placeholder="000000" maxLength={6} autoFocus
              style={{ textAlign: 'center', fontSize: '1.5rem', letterSpacing: '0.5em', fontWeight: 700 }} />
            {devOtp && <p className="dev-otp">Dev OTP: <strong>{devOtp}</strong></p>}
            <button type="submit" className="btn btn-primary login-btn" disabled={loading}>
              {loading ? <div className="spinner" style={{width:18,height:18}} /> : <>Verify <ArrowRight size={16} /></>}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => { setStep('phone'); setOtp(''); }}>Change number</button>
          </form>
        )}

        {step === 'profile' && (
          <form onSubmit={handleProfile} className="login-form">
            <label className="form-label">What should we call you?</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Your name" maxLength={60} autoFocus />
            <button type="submit" className="btn btn-primary login-btn" disabled={loading}>
              {loading ? <div className="spinner" style={{width:18,height:18}} /> : <>Get Started <ArrowRight size={16} /></>}
            </button>
          </form>
        )}

        <div className="login-extra">
          <p>NGO or Gov body? <Link to="/request-access">Request official access</Link></p>
          <p className="admin-link">System Admin? <Link to="/admin/login">Admin Login</Link></p>
        </div>
      </div>

      <Footer />
    </div>
  );
}
