import React, { useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext';
import api from '../api';
import { Building2, User, Phone, Mail, MapPin, FileText, Send, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import './RequestAccess.css';

const RequestAccess = () => {
  const { success, error } = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [tenantConfig, setTenantConfig] = useState(null);
  
  const [formData, setFormData] = useState({
    orgName: '',
    type: 'ngo',
    contactName: '',
    phone: '+91',
    email: '',
    pincodes: '',
    areaNames: '',
    department: '',
    authorityLevel: '1',
    categoryScopes: '',
    description: ''
  });

  useEffect(() => {
    api.getTenantConfig()
      .then(setTenantConfig)
      .catch(() => setTenantConfig(null));
  }, []);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.requestAccess(formData);
      success('Access request submitted successfully!');
      navigate('/login');
    } catch (err) {
      error(err.message || 'Failed to submit request');
    } finally {
      setLoading(false);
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

          <div className="form-group">
            <label><MapPin size={16} /> Operating Areas</label>
            <input type="text" name="areaNames" value={formData.areaNames} onChange={handleChange} placeholder="e.g. Ward 12, Kothrud" />
          </div>

          <div className="form-group">
            <label>Department</label>
            <select name="department" value={formData.department} onChange={handleChange}>
              <option value="">Select department</option>
              {(tenantConfig?.departments || []).map((department) => (
                <option key={department.code} value={department.code}>{department.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Authority Level</label>
            <select name="authorityLevel" value={formData.authorityLevel} onChange={handleChange}>
              {(tenantConfig?.authorityLevels || []).map((level) => (
                <option key={level.level} value={level.level}>{level.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group full">
            <label>Category Scopes</label>
            <input type="text" name="categoryScopes" value={formData.categoryScopes} onChange={handleChange} placeholder="e.g. infrastructure, environment, health_food" />
          </div>
        </div>

        <div className="form-group full">
          <label><FileText size={16} /> Short Description / Purpose</label>
          <textarea name="description" value={formData.description} onChange={handleChange} placeholder="Describe your organization's role and how you intend to use NagarSetu..." rows={4} required />
        </div>

        <button type="submit" className="btn-submit" disabled={loading}>
          {loading ? 'Submitting...' : <><Send size={18} /> Submit Access Request</>}
        </button>

        <p className="note">
          Our admin team will review your request and get in touch via phone within 48 hours for verification and credential sharing.
        </p>
      </form>
    </div>
  );
};

export default RequestAccess;
