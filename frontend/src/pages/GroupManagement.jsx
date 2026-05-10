import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../api';
import { Users, Plus, Shield, UserPlus, LogOut, ChevronRight, CheckCircle, Globe } from 'lucide-react';
import './GroupManagement.css';

const GroupManagement = () => {
  const { user, setUser } = useAuth();
  const { success, error } = useToast();
  
  const [groups, setGroups] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(true);
  
  const [createData, setCreateData] = useState({
    name: '',
    type: 'ngo',
    description: '',
    department: 'general',
    pincodes: ''
  });

  useEffect(() => {
    fetchGroups();
  }, []);

  const fetchGroups = async () => {
    try {
      const data = await api.getMyGroups();
      setGroups(data.groups);
    } catch (err) {
      error('Failed to fetch groups');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const pins = createData.pincodes.split(',').map(p => p.trim()).filter(p => p);
      await api.createGroup({ ...createData, pincodes: pins });
      success('Group created successfully');
      setShowCreate(false);
      fetchGroups();
    } catch (err) {
      error(err.message || 'Failed to create group');
    }
  };

  const handleSwitch = async (groupId) => {
    try {
      const data = await api.switchContext(groupId);
      // We need to re-fetch "me" or just update local user state
      const meData = await api.getMe(); // Simple way to refresh
      setUser(meData.user);
      success(groupId ? 'Switched to official context' : 'Switched back to citizen context');
    } catch (err) {
      error('Failed to switch context');
    }
  };

  const handlePromote = async (groupId, userId, role) => {
    try {
      await api.updateMemberRole(groupId, userId, role);
      success(`User role updated to ${role}`);
      fetchGroups();
    } catch (err) {
      error(err.message || 'Promotion failed');
    }
  };

  return (
    <div className="group-mgmt-container">
      <header className="page-header">
        <h1><Users size={28} /> Group Management</h1>
        <button className="btn-create-toggle" onClick={() => setShowCreate(!showCreate)}>
          {showCreate ? 'Cancel' : <><Plus size={18} /> Create Group</>}
        </button>
      </header>

      {showCreate && (
        <form className="create-group-form card" onSubmit={handleCreate}>
          <h3>Create New Organization</h3>
          <div className="input-group">
            <label>Name</label>
            <input type="text" value={createData.name} onChange={e => setCreateData({...createData, name: e.target.value})} placeholder="e.g. Clean City NGO" required />
          </div>
          <div className="input-group">
            <label>Type</label>
            <select value={createData.type} onChange={e => setCreateData({...createData, type: e.target.value})}>
              <option value="ngo">Community / NGO</option>
              <option value="authority">Government Body / Authority</option>
            </select>
          </div>
          {createData.type === 'authority' && (
            <div className="input-group">
              <label>Department</label>
              <select value={createData.department} onChange={e => setCreateData({...createData, department: e.target.value})}>
                <option value="roads">Roads & Transport</option>
                <option value="health">Health & Sanitation</option>
                <option value="police">Police & Safety</option>
                <option value="child_welfare">Child Welfare</option>
                <option value="fire">Fire & Emergency</option>
                <option value="general">General Administration</option>
              </select>
            </div>
          )}
          <div className="input-group">
            <label>Operating Pincodes (comma separated)</label>
            <input type="text" value={createData.pincodes} onChange={e => setCreateData({...createData, pincodes: e.target.value})} placeholder="e.g. 400001, 400002" />
          </div>
          <button type="submit" className="btn-primary">Create Organization</button>
        </form>
      )}

      <div className="groups-list">
        {loading ? (
          <p>Loading groups...</p>
        ) : groups.length === 0 ? (
          <div className="empty-state card">
            <Globe size={40} />
            <p>You haven't joined or created any groups yet.</p>
          </div>
        ) : (
          groups.map(group => {
            const myMember = group.members.find(m => m.user.toString() === user.id);
            const isAdmin = myMember?.role === 'admin';
            const isActive = user.activeGroupId === group._id;

            return (
              <div key={group._id} className={`group-card card ${isActive ? 'active' : ''}`}>
                <div className="group-info">
                  <div className="group-main">
                    <h3>{group.name}</h3>
                    <span className={`tag ${group.type}`}>{group.type.toUpperCase()}</span>
                  </div>
                  <p>{group.description || 'No description provided.'}</p>
                  <div className="group-meta">
                    <span><Users size={14} /> {group.members.length} members</span>
                    {isAdmin && <span className="admin-badge"><Shield size={14} /> Admin</span>}
                  </div>
                </div>

                <div className="group-actions">
                  {isActive ? (
                    <button className="btn-switch back" onClick={() => handleSwitch(null)}>
                      <LogOut size={16} /> Exit Official Mode
                    </button>
                  ) : (
                    <button className="btn-switch" onClick={() => handleSwitch(group._id)}>
                      <ChevronRight size={16} /> Act as {group.type.toUpperCase()}
                    </button>
                  )}
                </div>

                {isAdmin && (
                  <div className="admin-zone">
                    <h4>Member Roles</h4>
                    <div className="members-mini-list">
                      {group.members.map(m => (
                        <div key={m.user} className="mini-member-item">
                          <span>{m.user === user.id ? 'You' : `User ID: ...${m.user.slice(-4)}`}</span>
                          <select 
                            value={m.role} 
                            onChange={(e) => handlePromote(group._id, m.user, e.target.value)}
                            disabled={m.user === user.id}
                          >
                            <option value="member">Member (Citizen)</option>
                            <option value="staff">Staff (NGO/Auth Role)</option>
                            <option value="admin">Admin</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default GroupManagement;
