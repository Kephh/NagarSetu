import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import { api } from '../api';
import { CATEGORIES } from '../utils';
import { useToast } from '../context/ToastContext';
import { MapPin, Camera, AlertTriangle, Eye, EyeOff, Lock, Send, X, Search, Crosshair, Clock } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import './CreatePost.css';

// Fix leaflet icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

function MapPicker({ position, onPick }) {
  useMapEvents({
    click(e) { onPick([e.latlng.lat, e.latlng.lng]); },
  });
  return position ? <Marker position={position} /> : null;
}

function FlyTo({ center }) {
  const map = useMap();
  useEffect(() => { if (center) map.flyTo(center, 16, { duration: 1.2 }); }, [center, map]);
  return null;
}

export default function CreatePost() {
  const navigate = useNavigate();
  const { success: toastSuccess, error: toastError } = useToast();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [tenantConfig, setTenantConfig] = useState(null);

  // Form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [severity, setSeverity] = useState('medium');
  const [isUrgent, setIsUrgent] = useState(false);
  const [showName, setShowName] = useState(false);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [video, setVideo] = useState(null);
  const [videoPreview, setVideoPreview] = useState(null);

  // Location state
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [mapCenter, setMapCenter] = useState([18.5204, 73.8567]);
  const [pickedPos, setPickedPos] = useState(null);
  const [areaName, setAreaName] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [pincode, setPincode] = useState('');
  const [gpsStatus, setGpsStatus] = useState('idle');
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [locSearchQuery, setLocSearchQuery] = useState('');
  const [locSearchResults, setLocSearchResults] = useState([]);
  const searchDebounce = useRef(null);

  // Urgency cooldown
  const [urgencyAllowed, setUrgencyAllowed] = useState(true);
  const [urgencyReason, setUrgencyReason] = useState('');
  const [urgencyUntil, setUrgencyUntil] = useState(null);

  // Auto-detect GPS on mount
  useEffect(() => {
    api.getTenantConfig()
      .then(setTenantConfig)
      .catch(() => setTenantConfig(null));

    if ('geolocation' in navigator) {
      setGpsStatus('detecting');
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lt = pos.coords.latitude;
          const lg = pos.coords.longitude;
          setLat(lt.toFixed(6));
          setLng(lg.toFixed(6));
          setPickedPos([lt, lg]);
          setMapCenter([lt, lg]);
          setGpsStatus('found');
          // Reverse geocode
          try {
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lt}&lon=${lg}&format=json`);
            const data = await res.json();
            if (data.address) {
              const parts = [data.address.suburb, data.address.city || data.address.town, data.address.state].filter(Boolean);
              setAreaName(parts.join(', '));
              if (data.address.postcode) setPincode(data.address.postcode);
            }
          } catch {}
        },
        () => { setGpsStatus('manual'); },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    } else { setGpsStatus('manual'); }

    // Check urgency cooldown
    api.getKarmaHistory().then(data => {
      if (data?.urgency?.canUse) {
        const u = data.urgency.canUse;
        setUrgencyAllowed(u.allowed);
        if (!u.allowed) {
          setUrgencyReason(u.reason);
          setUrgencyUntil(u.until);
        }
      }
    }).catch(() => {});
  }, []);

  const categories = tenantConfig?.categories?.length
    ? tenantConfig.categories.map((cat) => {
        const fallback = CATEGORIES.find((item) => item.value === cat.code);
        return {
          value: cat.code,
          label: cat.name,
          icon: fallback?.icon || '',
          department: cat.department,
          minSeverity: cat.minSeverity,
        };
      })
    : CATEGORIES;

  // Location search (Nominatim)
  const handleLocSearch = (val) => {
    setLocSearchQuery(val);
    clearTimeout(searchDebounce.current);
    if (val.length < 3) { setLocSearchResults([]); return; }
    searchDebounce.current = setTimeout(async () => {
      try {
        setSearchingLocation(true);
        const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(val)}&format=json&limit=5&countrycodes=in`);
        const data = await res.json();
        setLocSearchResults(data);
      } catch {}
      finally { setSearchingLocation(false); }
    }, 400);
  };

  const selectLocResult = (r) => {
    const lt = parseFloat(r.lat);
    const lg = parseFloat(r.lon);
    setPickedPos([lt, lg]);
    setMapCenter([lt, lg]);
    setLat(lt.toFixed(6));
    setLng(lg.toFixed(6));
    setAreaName(r.display_name.split(',').slice(0, 3).join(', '));
    setLocSearchResults([]);
    setLocSearchQuery('');
  };

  const confirmMapLocation = () => {
    setShowMapPicker(false);
  };

  const handleMapPick = async (pos) => {
    setPickedPos(pos);
    setLat(pos[0].toFixed(6));
    setLng(pos[1].toFixed(6));
    // Reverse geocode
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${pos[0]}&lon=${pos[1]}&format=json`);
      const data = await res.json();
      if (data.address) {
        const parts = [data.address.suburb || data.address.village, data.address.city || data.address.town, data.address.state].filter(Boolean);
        setAreaName(parts.join(', '));
        if (data.address.postcode) setPincode(data.address.postcode);
      }
    } catch {}
  };

  const handlePhoto = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toastError('Photo must be under 5MB'); return; }
    setPhoto(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleVideo = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { toastError('Video must be under 20MB'); return; }
    setVideo(file);
    setVideoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !category) { toastError('Title and category are required'); return; }
    if (!lat || !lng || !areaName.trim()) { toastError('Please pick a location on the map'); return; }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('description', description.trim());
      fd.append('category', category);
      fd.append('severity', severity);
      fd.append('isUrgent', isUrgent);
      fd.append('showPosterName', showName);
      fd.append('isAnonymous', isAnonymous);
      fd.append('areaName', areaName.trim());
      fd.append('lat', lat);
      fd.append('lng', lng);
      if (pincode) fd.append('pincode', pincode);
      if (photo) fd.append('photo', photo);
      if (video) fd.append('video', video);

      const data = await api.createIncident(fd);
      setSuccess(true);
      toastSuccess('Incident reported successfully!');
      setTimeout(() => navigate(`/incident/${data.incident._id}`), 1000);
    } catch (err) { toastError(err.message || 'Failed to submit report'); }
    finally { setLoading(false); }
  };

  if (success) {
    return (
      <div className="create-page container">
        <div className="success-box animate-scale">
          <div className="success-check">✓</div>
          <h2>Report submitted</h2>
          <p>Your community can now validate it.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="create-page container">
      <div className="create-card animate-fade">
        <h1 className="create-title">Report an issue</h1>
        <p className="create-sub">Help your neighborhood by flagging civic problems</p>

        <form onSubmit={handleSubmit} className="create-form">

          {/* ─── Location ─── */}
          <div className="loc-section">
            <div className="loc-header">
              <MapPin size={15} />
              <span>Location</span>
              {gpsStatus === 'found' && <span className="loc-pill found">📍 Auto-detected</span>}
              {gpsStatus === 'detecting' && <span className="loc-pill detecting">Detecting…</span>}
            </div>

            {areaName ? (
              <div className="loc-picked">
                <span className="loc-name">{areaName}</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowMapPicker(true)}>
                  Change
                </button>
              </div>
            ) : (
              <button type="button" className="loc-choose-btn" onClick={() => setShowMapPicker(true)}>
                <MapPin size={18} />
                <span>Pick location on map</span>
              </button>
            )}
          </div>

          {/* Title */}
          <div className="field">
            <label>What's happening? *</label>
            <input type="text" placeholder="e.g. Pothole on main road causing accidents" value={title}
              onChange={(e) => setTitle(e.target.value)} maxLength={150} />
            <span className="field-hint">{title.length}/150</span>
          </div>

          {/* Description */}
          <div className="field">
            <label>Details</label>
            <textarea placeholder="Add context — how bad is it, how long has it been…" value={description}
              onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={2000} />
          </div>

          {/* Category */}
          <div className="field">
            <label>Category *</label>
            <div className="cat-grid">
              {categories.map((c) => (
                <button key={c.value} type="button" className={`cat-chip ${category === c.value ? 'active' : ''}`}
                  onClick={() => setCategory(c.value)}>
                  <span>{c.icon}</span>
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Severity */}
          <div className="field">
            <label>Severity *</label>
            <div className="sev-row">
              {[
                { val: 'low', label: 'Low', color: 'var(--severity-low)' },
                { val: 'medium', label: 'Medium', color: 'var(--severity-medium)' },
                { val: 'high', label: 'High', color: 'var(--severity-high)' },
                { val: 'critical', label: 'Critical', color: 'var(--severity-critical)' },
              ].map((s) => (
                <button key={s.val} type="button"
                  className={`sev-chip ${severity === s.val ? 'active' : ''}`}
                  style={severity === s.val ? { '--sev-color': s.color } : {}}
                  onClick={() => setSeverity(s.val)}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Urgency */}
          <label className={`toggle-row ${!urgencyAllowed ? 'disabled' : ''}`}>
            <div className="toggle-info">
              <AlertTriangle size={15} />
              <span>Mark urgent</span>
              {!urgencyAllowed && (
                <span className="urgency-cooldown-label">
                  <Clock size={12} />
                  {urgencyReason === 'restricted'
                    ? `Disabled until ${new Date(urgencyUntil).toLocaleDateString()}`
                    : `Cooldown until ${new Date(urgencyUntil).toLocaleTimeString()}`}
                </span>
              )}
            </div>
            <button type="button" className={`toggle-switch ${isUrgent ? 'on' : ''}`}
              disabled={!urgencyAllowed}
              onClick={() => urgencyAllowed && setIsUrgent(!isUrgent)}>
              <span className="toggle-thumb" />
            </button>
          </label>
          {isUrgent && <p className="field-warn">⚠ Misusing urgency will cost karma. 24h cooldown after use.</p>}

            {/* Photo & Video */}
            <div className="field media-upload-row" style={{ display: 'flex', gap: '1rem' }}>
              <div className="media-field" style={{ flex: 1 }}>
                <label><Camera size={15} /> Photo</label>
                {photoPreview ? (
                  <div className="photo-box">
                    <img src={photoPreview} alt="Preview" />
                    <button type="button" className="photo-remove" onClick={() => { setPhoto(null); setPhotoPreview(null); }}>
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="photo-upload-zone" style={{ minHeight: '100px', display: 'flex', flexDirection: 'column', gap: '0.5rem', padding: '0.5rem' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
                      <label className="btn btn-secondary btn-sm mobile-only-btn" style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                        <input type="file" accept="image/*" capture="camera" onChange={handlePhoto} hidden />
                        <Camera size={14} style={{ marginRight: '4px' }} /> Camera
                      </label>
                      <label className="btn btn-secondary btn-sm" style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                        <input type="file" accept="image/*" onChange={handlePhoto} hidden />
                        Upload
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <div className="media-field" style={{ flex: 1 }}>
                <label><Camera size={15} /> Video</label>
                {videoPreview ? (
                  <div className="photo-box">
                    <video src={videoPreview} autoPlay muted loop playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <button type="button" className="photo-remove" onClick={() => { setVideo(null); setVideoPreview(null); }}>
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="photo-upload-zone" style={{ minHeight: '100px', display: 'flex', flexDirection: 'column', gap: '0.5rem', padding: '0.5rem' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
                      <label className="btn btn-secondary btn-sm mobile-only-btn" style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                        <input type="file" accept="video/*" capture="camcorder" onChange={handleVideo} hidden />
                        <Camera size={14} style={{ marginRight: '4px' }} /> Record
                      </label>
                      <label className="btn btn-secondary btn-sm" style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                        <input type="file" accept="video/*" onChange={handleVideo} hidden />
                        Upload
                      </label>
                    </div>
                  </div>
                )}
              </div>
          </div>

          {/* Privacy */}
          <div className="privacy-box">
            <div className="privacy-title"><Lock size={14} /> Privacy</div>
            <label className="toggle-row compact">
              <div className="toggle-info"><Eye size={14} /> <span>Show my name</span></div>
              <button type="button" className={`toggle-switch sm ${showName ? 'on' : ''}`} onClick={() => setShowName(!showName)}>
                <span className="toggle-thumb" />
              </button>
            </label>
            <label className="toggle-row compact">
              <div className="toggle-info"><EyeOff size={14} /> <span>Post anonymously</span></div>
              <button type="button" className={`toggle-switch sm ${isAnonymous ? 'on' : ''}`} onClick={() => setIsAnonymous(!isAnonymous)}>
                <span className="toggle-thumb" />
              </button>
            </label>
          </div>

          <button type="submit" className="btn btn-primary submit-btn" disabled={loading}>
            {loading ? <div className="spinner" style={{ width: 18, height: 18 }} /> : <><Send size={15} /> Submit report</>}
          </button>
        </form>
      </div>

      {/* ─── Map Picker Modal ─── */}
      {showMapPicker && (
        <div className="modal-overlay" onClick={() => setShowMapPicker(false)}>
          <div className="map-picker-modal" onClick={(e) => e.stopPropagation()}>
            <div className="mpm-header">
              <h3>Pick location</h3>
              <button className="icon-btn" onClick={() => setShowMapPicker(false)}><X size={18} /></button>
            </div>

            <div className="mpm-search">
              <Search size={15} />
              <input type="text" placeholder="Search for a place…" value={locSearchQuery}
                onChange={(e) => handleLocSearch(e.target.value)} />
              {searchingLocation && <div className="spinner" style={{ width: 16, height: 16 }} />}
            </div>

            {locSearchResults.length > 0 && (
              <ul className="mpm-results">
                {locSearchResults.map((r, i) => (
                  <li key={i}>
                    <button onClick={() => selectLocResult(r)}>
                      <MapPin size={13} />
                      <span>{r.display_name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mpm-map">
              <MapContainer center={mapCenter} zoom={14} style={{ width: '100%', height: '100%' }} scrollWheelZoom={true}>
                <TileLayer
                  attribution='&copy; OpenStreetMap'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <FlyTo center={mapCenter} />
                <MapPicker position={pickedPos} onPick={handleMapPick} />
              </MapContainer>
              <div className="mpm-hint">Click on the map to pin your location</div>
            </div>

            {pickedPos && (
              <div className="mpm-footer">
                <div className="mpm-loc-info">
                  <MapPin size={14} />
                  <span>{areaName || `${lat}, ${lng}`}</span>
                </div>
                <button className="btn btn-primary" onClick={confirmMapLocation}>Confirm location</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
