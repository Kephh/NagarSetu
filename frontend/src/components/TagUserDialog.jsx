import React, { useState, useEffect, useRef } from 'react';
import { Search, X, Calendar, User as UserIcon, Shield, Briefcase, FileText } from 'lucide-react';
import api from '../api';
import { useToast } from '../context/ToastContext';
import './TagUserDialog.css';

export default function TagUserDialog({ isOpen, onClose, onTag, groupType }) {
  const { error } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const debounceRef = useRef(null);

  const [formData, setFormData] = useState({
    role: 'member',
    validFrom: new Date().toISOString().split('T')[0],
    validTo: '',
    description: '',
  });

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      setSearchResults([]);
      setSelectedUser(null);
      setFormData({
        role: 'member',
        validFrom: new Date().toISOString().split('T')[0],
        validTo: '',
        description: '',
      });
    }
  }, [isOpen]);

  const handleSearch = (q) => {
    setSearchQuery(q);
    if (!q || q.length < 2) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const data = await api.searchUsers(q);
        setSearchResults(data.users || []);
      } catch (err) {
        console.error(err);
      } finally {
        setSearching(false);
      }
    }, 400);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedUser) return error('Please select a user to tag');

    try {
      await onTag({
        userId: selectedUser._id,
        role: formData.role,
        validFrom: formData.validFrom || null,
        validTo: formData.validTo || null,
        description: formData.description,
      });
      onClose();
    } catch (err) {
      error(err.message || 'Failed to tag user');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay animate-fade">
      <div className="modal-content tag-dialog card">
        <button className="modal-close" onClick={onClose}><X size={20} /></button>
        
        <h2>Tag User to Authority</h2>
        <p className="modal-subtitle">Provision access for a user to this group.</p>

        <form onSubmit={handleSubmit} className="tag-form">
          {/* User Selection */}
          <div className="form-group">
            <label>Select User</label>
            {!selectedUser ? (
              <div className="user-search-container">
                <div className="search-input-wrapper">
                  <Search size={16} />
                  <input 
                    type="text" 
                    placeholder="Search by ID (NS-...) or Name..." 
                    value={searchQuery}
                    onChange={e => handleSearch(e.target.value)}
                    autoFocus
                  />
                  {searching && <div className="mini-spinner" />}
                </div>
                {searchResults.length > 0 && (
                  <div className="search-dropdown">
                    {searchResults.map(u => (
                      <div key={u._id} className="search-item" onClick={() => setSelectedUser(u)}>
                        <div className="si-avatar">{u.avatar ? <img src={u.avatar} alt=""/> : <UserIcon size={16}/>}</div>
                        <div className="si-info">
                          <strong>{u.name || 'Citizen'}</strong>
                          <span className="si-id">{u.readableId}</span>
                        </div>
                        <span className="si-role">{u.role}</span>
                      </div>
                    ))}
                  </div>
                )}
                {searchQuery.length >= 2 && !searching && searchResults.length === 0 && (
                  <div className="search-dropdown empty">No users found. Try searching by NS-ID.</div>
                )}
              </div>
            ) : (
              <div className="selected-user-card">
                <div className="su-info">
                  <div className="su-avatar"><UserIcon size={18}/></div>
                  <div>
                    <strong>{selectedUser.name || 'Citizen'}</strong>
                    <span>{selectedUser.readableId}</span>
                  </div>
                </div>
                <button type="button" className="btn-clear-user" onClick={() => setSelectedUser(null)}>Change</button>
              </div>
            )}
          </div>

          <div className="form-row">
            {/* Role */}
            <div className="form-group">
              <label><Shield size={14}/> Role</label>
              <select value={formData.role} onChange={e => setFormData({...formData, role: e.target.value})}>
                <option value="member">Member</option>
                <option value="staff">Staff (Operational)</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            {/* Dates */}
            <div className="form-group">
              <label><Calendar size={14}/> Valid From</label>
              <input 
                type="date" 
                value={formData.validFrom} 
                onChange={e => setFormData({...formData, validFrom: e.target.value})} 
                required
              />
            </div>
            <div className="form-group">
              <label><Calendar size={14}/> Valid To (Optional)</label>
              <input 
                type="date" 
                value={formData.validTo} 
                onChange={e => setFormData({...formData, validTo: e.target.value})} 
                min={formData.validFrom}
              />
              <span className="field-hint">Leave empty for indefinite access</span>
            </div>
          </div>

          {/* Description */}
          <div className="form-group">
            <label><FileText size={14}/> Description / Reason</label>
            <input 
              type="text" 
              placeholder="e.g. Ward 5 Field Officer, IT Admin..." 
              value={formData.description}
              onChange={e => setFormData({...formData, description: e.target.value})}
            />
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-cancel" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={!selectedUser}>Tag User</button>
          </div>
        </form>
      </div>
    </div>
  );
}
