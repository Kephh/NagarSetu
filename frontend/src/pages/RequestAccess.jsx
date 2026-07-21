import React, { useState } from 'react';
import { useToast } from '../context/ToastContext';
import api from '../api';
import { Building2, User, Phone, Mail, MapPin, FileText, Send, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import './RequestAccess.css';

const RequestAccess = () => {
  const { success, error } = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [requestId, setRequestId] = useState('');
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusResult, setStatusResult] = useState(null);
  const [statusInput, setStatusInput] = useState({
    requestId: '',
    phone: '',
  });
  
  const [formData, setFormData] = useState({
    orgName: '',
    type: 'ngo',
    contactName: '',
    phone: '+91',
    email: '',
    pincodes: '',
    description: ''
  });

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await api.requestAccess(formData);
      setRequestId(data.requestId || '');
      setStatusInput((prev) => ({ ...prev, requestId: data.requestId || prev.requestId, phone: formData.phone || prev.phone }));
      success('Access request submitted successfully! Save your request ID to track status.');
    } catch (err) {
      error(err.message || 'Failed to submit request');
    } finally {
      setLoading(false);
    }
  };

  const handleStatusLookup = async (e) => {
    e.preventDefault();
    setStatusLoading(true);
    try {
      const requestId = statusInput.requestId.trim();
      const phone = statusInput.phone.trim();
      const lookup = { requestId };

      if (/^\+91[6-9]\d{9}$/.test(phone)) {
        lookup.phone = phone;
      }

      if (!lookup.requestId && !lookup.phone) {
        throw new Error('Enter a request ID or a full phone number');
      }

      const data = await api.lookupAccessRequestStatus(lookup);
      setStatusResult(data.request);
    } catch (err) {
      setStatusResult(null);
      error(err.message || 'Status lookup failed');
    } finally {
      setStatusLoading(false);
    }
  };

  return (
    <div className="request-access-container">
      <header className="page-header">
        <button className="back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={20} />
        </button>
        <h1>Request Official Access</h1>
        <p>For NGOs, Community Groups, and Government Authorities</p>
      </header>

      <form className="request-form card" onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="form-group">
            <label><Building2 size={16} /> Organization Name</label>
            <input type="text" name="orgName" value={formData.orgName} onChange={handleChange} placeholder="e.g. Clean City Foundation" required />
          </div>

          <div className="form-group">
            <label>Organization Type</label>
            <select name="type" value={formData.type} onChange={handleChange}>
              <option value="ngo">NGO / Community Group</option>
              <option value="authority">Government Authority / Body</option>
            </select>
          </div>

          <div className="form-group">
            <label><User size={16} /> Primary Contact Name</label>
            <input type="text" name="contactName" value={formData.contactName} onChange={handleChange} placeholder="Full Name" required />
          </div>

          <div className="form-group">
            <label><Phone size={16} /> Contact Phone</label>
            <input type="tel" name="phone" value={formData.phone} onChange={handleChange} placeholder="+91XXXXXXXXXX" required />
          </div>

          <div className="form-group">
            <label><Mail size={16} /> Contact Email (Optional)</label>
            <input type="email" name="email" value={formData.email} onChange={handleChange} placeholder="email@org.com" />
          </div>

          <div className="form-group">
            <label><MapPin size={16} /> Operating Pincodes</label>
            <input type="text" name="pincodes" value={formData.pincodes} onChange={handleChange} placeholder="e.g. 400001, 400002" required />
          </div>
        </div>

        <div className="form-group full">
          <label><FileText size={16} /> Short Description / Purpose</label>
          <textarea name="description" value={formData.description} onChange={handleChange} placeholder="Describe your organization's role and how you intend to use nagarsathi..." rows={4} required />
        </div>

        <button type="submit" className="btn-submit" disabled={loading}>
          {loading ? 'Submitting...' : <><Send size={18} /> Submit Access Request</>}
        </button>

        <p className="note">
          Our admin team will review your request and get in touch via phone within 48 hours for verification and credential sharing.
        </p>

        {requestId && (
          <p className="note" style={{ marginTop: 8 }}>
            Request ID: <strong>{requestId}</strong>
          </p>
        )}
      </form>

      <form className="request-form card" onSubmit={handleStatusLookup} style={{ marginTop: '1rem' }}>
        <h3 style={{ marginBottom: '0.75rem' }}>Check Request Status</h3>
        <div className="form-grid">
          <div className="form-group">
            <label>Request ID</label>
            <input
              type="text"
              name="requestId"
              value={statusInput.requestId}
              onChange={(e) => setStatusInput({ ...statusInput, requestId: e.target.value })}
              placeholder="Paste your request ID"
            />
          </div>

          <div className="form-group">
            <label><Phone size={16} /> Phone (optional)</label>
            <input
              type="tel"
              name="phone"
              value={statusInput.phone}
              onChange={(e) => setStatusInput({ ...statusInput, phone: e.target.value })}
              placeholder="Optional: +91XXXXXXXXXX"
            />
          </div>
        </div>

        <button type="submit" className="btn-submit" disabled={statusLoading}>
          {statusLoading ? 'Checking...' : 'Check Status'}
        </button>

        {statusResult && (
          <div className="note" style={{ marginTop: 12 }}>
            Status: <strong>{statusResult.status.toUpperCase()}</strong>
            {statusResult.adminNote ? ` | Admin note: ${statusResult.adminNote}` : ''}
          </div>
        )}
      </form>
    </div>
  );
};

export default RequestAccess;
