import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../api';
import { User, MapPin, FileText, Save, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import './EditProfile.css';

const EditProfile = () => {
  const { user, setUser } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();
  
  const [formData, setFormData] = useState({
    name: user?.name || '',
    bio: user?.bio || '',
    homePincode: user?.location?.homePincode || '',
    homeArea: user?.location?.homeArea || ''
  });
  
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await api.updateProfile(formData);
      setUser({ ...user, ...data.user });
      success('Profile updated successfully');
      navigate(-1);
    } catch (err) {
      error(err.message || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="edit-profile-container">
      <header className="edit-profile-header">
        <button className="back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={20} />
        </button>
        <h1>Edit Profile</h1>
      </header>

      <form className="edit-profile-form" onSubmit={handleSubmit}>
        <div className="form-section">
          <label><User size={16} /> Full Name</label>
          <input 
            type="text" 
            name="name" 
            value={formData.name} 
            onChange={handleChange} 
            placeholder="Enter your name"
            required
          />
        </div>

        <div className="form-section">
          <label><FileText size={16} /> Bio</label>
          <textarea 
            name="bio" 
            value={formData.bio} 
            onChange={handleChange} 
            placeholder="Tell us about yourself..."
            maxLength={250}
            rows={3}
          />
          <span className="char-count">{formData.bio.length}/250</span>
        </div>

        <div className="form-section">
          <label><MapPin size={16} /> Home Pincode</label>
          <input 
            type="text" 
            name="homePincode" 
            value={formData.homePincode} 
            onChange={handleChange} 
            placeholder="6-digit pincode"
            pattern="\d{6}"
          />
        </div>

        <div className="form-section">
          <label><MapPin size={16} /> Home Area</label>
          <input 
            type="text" 
            name="homeArea" 
            value={formData.homeArea} 
            onChange={handleChange} 
            placeholder="Locality, Building, etc."
          />
        </div>

        <button className="btn-save" type="submit" disabled={loading}>
          {loading ? 'Saving...' : <><Save size={18} /> Save Changes</>}
        </button>
      </form>
    </div>
  );
};

export default EditProfile;
