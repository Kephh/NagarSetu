import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Link } from 'react-router-dom';
import api from '../api';
import { Users, Plus, Shield, UserPlus, LogOut, ChevronRight, CheckCircle, Globe, AlertTriangle, Lock, Search, X } from 'lucide-react';
import TagUserDialog from '../components/TagUserDialog';
import './GroupManagement.css';

const TYPE_LABELS = {
  community: { label: 'Community', color: 'type-community', desc: 'Volunteer coordination & neighborhood initiatives' },
  ngo: { label: 'NGO', color: 'type-ngo', desc: 'Non-profit civic engagement organization' },
  authority: { label: 'Government', color: 'type-authority', desc: 'Official government department' },
};

const GroupManagement = () => {
  const { user, setUser } = useAuth();
  const { success, error } = useToast();

  const [tab, setTab] = useState('my'); // 'my' | 'discover'
  const [groups, setGroups] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(true);

  // Discover state
  const [discoverGroups, setDiscoverGroups] = useState([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('popular');
  const [discoverPagination, setDiscoverPagination] = useState({ page: 1, total: 0, pages: 0 });
  const debounceRef = useRef(null);

  // Tagging State
  const [tagDialog, setTagDialog] = useState({ isOpen: false, groupId: null, groupType: null });
  const [expandedMembersGroup, setExpandedMembersGroup] = useState(null);
  const [groupMembers, setGroupMembers] = useState({}); // { groupId: [] }

  const [createData, setCreateData] = useState({
    name: '',
    type: 'community',
    description: '',
    department: 'general',
    pincodes: ''
  });

  useEffect(() => { fetchGroups(); }, []);

  useEffect(() => {
    if (tab === 'discover') loadDiscover(1);
  }, [tab, typeFilter, sortBy]);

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

  const loadDiscover = useCallback(async (page = 1) => {
    setDiscoverLoading(true);
    try {
      const params = { page, limit: 20, sort: sortBy };
      if (searchQuery.trim().length >= 2) params.q = searchQuery.trim();
      if (typeFilter) params.type = typeFilter;
      const data = await api.discoverGroups(params);
      setDiscoverGroups(data.groups || []);
      setDiscoverPagination(data.pagination || { page: 1, total: 0, pages: 0 });
    } catch (err) {
      console.warn('Failed to load groups', err);
    } finally {
      setDiscoverLoading(false);
    }
  }, [searchQuery, typeFilter, sortBy]);

  const handleSearchChange = (val) => {
    setSearchQuery(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      loadDiscover(1);
    }, 400);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const pins = createData.pincodes.split(',').map(p => p.trim()).filter(p => p);
      await api.createGroup({ ...createData, pincodes: pins });
      success('Group created successfully');
      setShowCreate(false);
      setCreateData({ name: '', type: 'community', description: '', department: 'general', pincodes: '' });
      fetchGroups();
    } catch (err) {
      error(err.message || 'Failed to create group');
    }
  };

  const handleJoin = async (groupId, type) => {
    try {
      const reason = type === 'ngo' ? window.prompt('Reason for joining (Optional):') : undefined;
      const res = await api.joinGroup(groupId, reason);
      success(res.message);
      fetchGroups();
      // Update discover list
      setDiscoverGroups(prev => prev.map(g => g._id === groupId ? { ...g, isPending: type === 'ngo', isMember: type === 'community', memberCount: type === 'community' ? (g.memberCount || 0) + 1 : g.memberCount } : g));
    } catch (err) {
      error(err.message || 'Failed to request join');
    }
  };

  const handleSwitch = async (groupId) => {
    try {
      await api.switchContext(groupId);
      const meData = await api.getMe();
      setUser(meData.user);
      success(groupId ? 'Switched to official context' : 'Switched back to citizen context');
    } catch (err) {
      error(err.message || 'Failed to switch context');
    }
  };

  const handleTagUserSubmit = async (data) => {
    await api.tagUser(tagDialog.groupId, data);
    success('User tagged successfully');
    fetchGroups();
    if (expandedMembersGroup === tagDialog.groupId) {
      loadMembers(tagDialog.groupId);
    }
  };

  const loadMembers = async (groupId) => {
    try {
      const data = await api.getGroupMembers(groupId);
      setGroupMembers(prev => ({ ...prev, [groupId]: data.members }));
    } catch (err) {
      error('Failed to load members');
    }
  };

  const toggleMembers = (groupId) => {
    if (expandedMembersGroup === groupId) {
      setExpandedMembersGroup(null);
    } else {
      setExpandedMembersGroup(groupId);
      loadMembers(groupId);
    }
  };

  const handlePromote = async (groupId, tagId, role) => {
    try {
      await api.updateMemberRole(groupId, tagId, role);
      success(`Role updated to ${role}`);
      loadMembers(groupId);
      fetchGroups();
    } catch (err) {
      error(err.message || 'Failed to update role');
    }
  };

  const handleRevoke = async (groupId, tagId) => {
    if (!window.confirm('Are you sure you want to revoke this access tag?')) return;
    try {
      const reason = window.prompt('Reason for revoking (optional):');
      await api.revokeTag(groupId, tagId, reason);
      success('Access revoked');
      loadMembers(groupId);
      fetchGroups();
    } catch (err) {
      error(err.message || 'Failed to revoke tag');
    }
  };

  const isAdmin = user?.role === 'admin';

  return (
    <div className="group-mgmt-container">
      <header className="page-header">
        <h1><Users size={28} /> My Groups</h1>
        <div className="page-header-actions">
          {tab === 'my' && (
            <button className="btn-create-toggle" onClick={() => setShowCreate(!showCreate)}>
              {showCreate ? 'Cancel' : <><Plus size={18} /> Create</>}
            </button>
          )}
        </div>
      </header>

      {/* Tabs */}
      <div className="group-tabs">
        <button className={`group-tab ${tab === 'my' ? 'active' : ''}`} onClick={() => setTab('my')}>
          <Users size={16} /> My Groups {groups.length > 0 && <span className="tab-count">{groups.length}</span>}
        </button>
        <button className={`group-tab ${tab === 'discover' ? 'active' : ''}`} onClick={() => setTab('discover')}>
          <Search size={16} /> Discover & Join
        </button>
      </div>

      {/* ─── MY GROUPS TAB ─── */}
      {tab === 'my' && (
        <>
          {showCreate && (
            <form className="create-group-form card" onSubmit={handleCreate}>
              <h3>Create New Group</h3>
              <div className="input-group">
                <label>Name</label>
                <input type="text" value={createData.name} onChange={e => setCreateData({...createData, name: e.target.value})} placeholder="e.g. Clean City Volunteers" required />
              </div>
              <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                <label>Type</label>
                <div className="type-selector">
                  <button type="button" className={`type-option ${createData.type === 'community' ? 'selected' : ''}`} onClick={() => setCreateData({...createData, type: 'community'})}>
                    <Globe size={18} />
                    <div><strong>Community</strong><span>Volunteer coordination, cleanup drives, neighborhood watch</span></div>
                  </button>
                  <button type="button" className={`type-option ${createData.type === 'ngo' ? 'selected' : ''}`} onClick={() => setCreateData({...createData, type: 'ngo'})}>
                    <Shield size={18} />
                    <div><strong>NGO</strong><span>Non-profit civic organization (requires admin verification)</span></div>
                  </button>
                  <button type="button" className={`type-option ${createData.type === 'authority' ? 'selected' : ''}`} onClick={() => setCreateData({...createData, type: 'authority'})}>
                    <Lock size={18} />
                    <div><strong>Government Body</strong><span>Official department (requires admin verification)</span></div>
                  </button>
                </div>
              </div>
              <div className="input-group">
                <label>Description</label>
                <textarea value={createData.description} onChange={e => setCreateData({...createData, description: e.target.value})} placeholder="What does this group do?" rows={2} maxLength={500} />
              </div>
              {createData.type !== 'community' && (
                <div className="input-group">
                  <label>Department</label>
                  <select value={createData.department} onChange={e => setCreateData({...createData, department: e.target.value})}>
                    <option value="roads">Roads & Transport</option>
                    <option value="sanitation">Sanitation</option>
                    <option value="health">Health</option>
                    <option value="police">Police & Safety</option>
                    <option value="child_welfare">Child Welfare</option>
                    <option value="fire">Fire & Emergency</option>
                    <option value="environment">Environment</option>
                    <option value="general">General Administration</option>
                  </select>
                </div>
              )}
              <div className="input-group">
                <label>Operating Pincodes (comma separated)</label>
                <input type="text" value={createData.pincodes} onChange={e => setCreateData({...createData, pincodes: e.target.value})} placeholder="e.g. 400001, 400002" />
              </div>
              <button type="submit" className="btn-primary">Create Group</button>
              {createData.type !== 'community' && (
                <p className="create-note"><AlertTriangle size={14} /> This group will start unverified. A system administrator must approve it before official powers are unlocked.</p>
              )}
            </form>
          )}

          <div className="groups-list">
            {loading ? (
              <div className="loading-center"><div className="spinner" /></div>
            ) : groups.length === 0 ? (
              <div className="empty-state card">
                <Globe size={40} />
                <p>You haven't joined or created any groups yet.</p>
                <span className="empty-hint">Create a community group or <button className="link-btn" onClick={() => setTab('discover')}>discover groups to join</button>.</span>
              </div>
            ) : (
              groups.map(group => {
                const isGroupAdmin = group.myRole === 'admin';
                const isActive = user.activeGroupId === group._id;
                const canSwitch = group.isVerified && group.type !== 'community';
                const typeInfo = TYPE_LABELS[group.type] || TYPE_LABELS.community;

                return (
                  <div key={group._id} className={`group-card card ${isActive ? 'active' : ''}`}>
                    <div className="group-info">
                      <div className="group-main">
                        <h3>{group.name}</h3>
                        <div className="group-badges">
                          <span className={`tag ${typeInfo.color}`}>{typeInfo.label}</span>
                          {group.isVerified && <span className="verified-badge"><CheckCircle size={12} /> Verified</span>}
                          {!group.isVerified && group.type !== 'community' && <span className="unverified-badge">Unverified</span>}
                        </div>
                      </div>
                      <p>{group.description || typeInfo.desc}</p>
                      <div className="group-meta">
                        <span><Users size={14} /> {group.memberCount} member{group.memberCount !== 1 ? 's' : ''}</span>
                        {isGroupAdmin && <span className="admin-badge"><Shield size={14} /> Admin</span>}
                        <span className="my-role-badge">My Role: {group.myRole}</span>
                        {group.myValidTo && <span className="tag-expiry">Expires: {new Date(group.myValidTo).toLocaleDateString()}</span>}
                        {group.department && group.type !== 'community' && <span className="dept-badge">{group.department.replace(/_/g, ' ')}</span>}
                      </div>
                    </div>

                    <div className="group-actions">
                      {canSwitch ? (
                        isActive ? (
                          <button className="btn-switch back" onClick={() => handleSwitch(null)}><LogOut size={16} /> Exit Official Mode</button>
                        ) : (
                          <button className="btn-switch" onClick={() => handleSwitch(group._id)}><ChevronRight size={16} /> Act as {typeInfo.label}</button>
                        )
                      ) : (
                        group.type !== 'community' && !group.isVerified && (
                          <div className="verification-notice"><Lock size={14} /><span>Pending system admin verification</span></div>
                        )
                      )}
                    </div>

                    {isGroupAdmin && (
                      <div className="admin-zone">
                        <div className="az-header">
                          <button className="btn-toggle-members" onClick={() => toggleMembers(group._id)}>
                            {expandedMembersGroup === group._id ? 'Hide Members' : 'Manage Members'}
                          </button>
                          <button className="btn-tag-user" onClick={() => setTagDialog({ isOpen: true, groupId: group._id, groupType: group.type })}>
                            <UserPlus size={14} /> Tag User
                          </button>
                        </div>
                        
                        {expandedMembersGroup === group._id && (
                          <div className="members-full-list">
                            {groupMembers[group._id] ? (
                              groupMembers[group._id].map(tag => (
                                <div key={tag._id} className="mini-member-item">
                                  <div className="mmi-info">
                                    <strong>{tag.userId?.name || 'Citizen'} <span className="mmi-id">({tag.userId?.readableId})</span></strong>
                                    {tag.userId?._id === user.id && <span className="mmi-you">You</span>}
                                    <div className="mmi-meta">
                                      {tag.validTo ? <span>Valid till {new Date(tag.validTo).toLocaleDateString()}</span> : <span>Indefinite</span>}
                                      {tag.description && <span className="mmi-desc" title={tag.description}>• {tag.description}</span>}
                                    </div>
                                  </div>
                                  <div className="mmi-actions">
                                    <select value={tag.role} onChange={e => handlePromote(group._id, tag._id, e.target.value)} disabled={tag.userId?._id === user.id}>
                                      <option value="member">Member</option>
                                      <option value="staff">Staff</option>
                                      <option value="admin">Admin</option>
                                    </select>
                                    <button className="btn-revoke" onClick={() => handleRevoke(group._id, tag._id)} disabled={tag.userId?._id === user.id}>
                                      <X size={14}/> Revoke
                                    </button>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <div className="mini-spinner" />
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* ─── DISCOVER TAB ─── */}
      {tab === 'discover' && (
        <div className="discover-section">
          <div className="discover-controls">
            <div className="discover-search">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search groups by name..."
                value={searchQuery}
                onChange={e => handleSearchChange(e.target.value)}
              />
              {searchQuery && (
                <button className="search-clear" onClick={() => { setSearchQuery(''); loadDiscover(1); }}>
                  <X size={14} />
                </button>
              )}
            </div>
            <div className="discover-filters">
              <div className="filter-chips">
                <button className={`filter-chip ${!typeFilter ? 'active' : ''}`} onClick={() => setTypeFilter('')}>All</button>
                <button className={`filter-chip ${typeFilter === 'community' ? 'active' : ''}`} onClick={() => setTypeFilter('community')}>Community</button>
                <button className={`filter-chip ${typeFilter === 'ngo' ? 'active' : ''}`} onClick={() => setTypeFilter('ngo')}>NGO</button>
                <button className={`filter-chip ${typeFilter === 'authority' ? 'active' : ''}`} onClick={() => setTypeFilter('authority')}>Government</button>
              </div>
              <select className="sort-select" value={sortBy} onChange={e => setSortBy(e.target.value)}>
                <option value="popular">Most Popular</option>
                <option value="newest">Newest</option>
                <option value="name">A-Z</option>
              </select>
            </div>
          </div>

          {discoverLoading ? (
            <div className="loading-center"><div className="spinner" /></div>
          ) : discoverGroups.length === 0 ? (
            <div className="empty-state card">
              <Search size={40} />
              <p>{searchQuery ? `No groups found for "${searchQuery}"` : 'No groups available yet. Be the first to create one!'}</p>
            </div>
          ) : (
            <>
              <div className="discover-list">
                {discoverGroups.map(g => {
                  const typeInfo = TYPE_LABELS[g.type] || TYPE_LABELS.community;
                  return (
                    <div key={g._id} className="discover-card">
                      <div className="dc-left">
                        <div className="dc-header">
                          <h3>{g.name}</h3>
                          <div className="group-badges">
                            <span className={`tag ${typeInfo.color}`}>{typeInfo.label}</span>
                            {g.isVerified && <span className="verified-badge"><CheckCircle size={12} /> Verified</span>}
                          </div>
                        </div>
                        {g.description && <p className="dc-desc">{g.description}</p>}
                        <div className="dc-meta">
                          <span><Users size={13} /> {g.memberCount} member{g.memberCount !== 1 ? 's' : ''}</span>
                          {g.department && g.type !== 'community' && <span className="dept-badge">{g.department.replace(/_/g, ' ')}</span>}
                          {g.operatingArea?.pincodes?.length > 0 && (
                            <span className="dc-area">{g.operatingArea.pincodes.slice(0, 3).join(', ')}{g.operatingArea.pincodes.length > 3 ? ` +${g.operatingArea.pincodes.length - 3}` : ''}</span>
                          )}
                        </div>
                      </div>
                      <div className="dc-action">
                        {g.isMember ? (
                          <span className="dc-joined"><CheckCircle size={16} /> Joined</span>
                        ) : g.isPending ? (
                          <span className="dc-joined pending"><Lock size={14} /> Requested</span>
                        ) : g.type === 'authority' ? (
                          <span className="dc-locked"><Lock size={14}/> Admin Only</span>
                        ) : (
                          <button className="btn-join" onClick={() => handleJoin(g._id, g.type)}>
                            <UserPlus size={16} /> {g.type === 'ngo' ? 'Request to Join' : 'Join'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {discoverPagination.pages > 1 && (
                <div className="discover-pagination">
                  <button disabled={discoverPagination.page <= 1} onClick={() => loadDiscover(discoverPagination.page - 1)}>← Prev</button>
                  <span>Page {discoverPagination.page} of {discoverPagination.pages}</span>
                  <button disabled={discoverPagination.page >= discoverPagination.pages} onClick={() => loadDiscover(discoverPagination.page + 1)}>Next →</button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tag User Dialog */}
      <TagUserDialog 
        isOpen={tagDialog.isOpen} 
        onClose={() => setTagDialog({ isOpen: false, groupId: null, groupType: null })}
        onTag={handleTagUserSubmit}
        groupType={tagDialog.groupType}
      />
    </div>
  );
};

export default GroupManagement;
