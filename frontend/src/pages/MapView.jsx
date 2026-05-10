import { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import { api } from '../api';
import { getCategoryIcon, getCategoryLabel, SEVERITY_LABELS, timeAgo } from '../utils';
import { useNavigate } from 'react-router-dom';
import Footer from '../components/Footer';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './MapView.css';

// Fix leaflet default icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const severityColors = { critical: '#DC2626', high: '#EA580C', medium: '#D97706', low: '#16A34A' };

function createIcon(severity) {
  const color = severityColors[severity] || '#6B7280';
  return L.divIcon({
    className: 'custom-pin',
    html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

function LocationSetter({ coords }) {
  const map = useMap();
  useEffect(() => { if (coords) map.setView(coords, 13); }, [coords, map]);
  return null;
}

export default function MapView() {
  const [pins, setPins] = useState([]);
  const [center, setCenter] = useState([18.5204, 73.8567]); // Pune default
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    // Try to get user location
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCenter([pos.coords.latitude, pos.coords.longitude]),
        () => {}, { enableHighAccuracy: true, timeout: 5000 }
      );
    }
  }, []);

  useEffect(() => {
    async function load() {
      try {
        const data = await api.getMapPins({ lat: center[0], lng: center[1], radius: 10000 });
        setPins(data.pins || []);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    }
    load();
  }, [center]);

  return (
    <div className="map-page">
      <MapContainer center={center} zoom={13} className="map-container" scrollWheelZoom={true}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <LocationSetter coords={center} />
        {pins.map((pin) => (
          <Marker key={pin._id} position={[pin.location.coordinates[1], pin.location.coordinates[0]]}
            icon={createIcon(pin.effectiveSeverity || pin.severity)}>
            <Popup>
              <div className="map-popup" onClick={() => navigate(`/incident/${pin._id}`)}>
                <span className="mp-cat">{getCategoryIcon(pin.category)} {getCategoryLabel(pin.category)}</span>
                <strong className="mp-title">{pin.title}</strong>
                <span className="mp-meta">{SEVERITY_LABELS[pin.effectiveSeverity || pin.severity]} · {timeAgo(pin.createdAt)}</span>
                <span className="mp-votes">✅ {pin.confirmCount} · ❌ {pin.disputeCount}</span>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      <div className="map-count animate-fade">{pins.length} incidents in view</div>
      <Footer />
    </div>
  );
}
