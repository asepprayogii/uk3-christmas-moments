'use client';
import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';

// Peta Leaflet + ubin OpenStreetMap: tanpa API key. Hanya dipakai di halaman admin.
export default function LocationMap({ lat, lng, radius, onPick }) {
  const box = useRef(null), parts = useRef(null), pick = useRef(onPick);
  const [ready, setReady] = useState(false);
  pick.current = onPick;

  useEffect(() => {
    let map, cancelled = false;
    import('leaflet').then(mod => {
      if (cancelled) return;
      const L = mod.default || mod;
      map = L.map(box.current, { center: [lat, lng], zoom: 17, scrollWheelZoom: false });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
      const circle = L.circle([lat, lng], { radius, color: '#5D1E21', weight: 2, fillColor: '#A6824A', fillOpacity: 0.22, interactive: false }).addTo(map);
      const marker = L.marker([lat, lng], { draggable: true, keyboard: true, title: 'Titik acara', icon: L.divIcon({ className: 'pin', html: '<span></span>', iconSize: [30, 30], iconAnchor: [15, 15] }) }).addTo(map);
      marker.on('drag', () => circle.setLatLng(marker.getLatLng()));
      marker.on('dragend', () => { const p = marker.getLatLng(); pick.current(p.lat, p.lng); });
      map.on('click', e => pick.current(e.latlng.lat, e.latlng.lng));
      parts.current = { map, marker, circle };
      setReady(true);
    });
    return () => { cancelled = true; parts.current = null; map?.remove(); };
  }, []); // peta dibuat sekali, perubahan diterapkan di bawah

  useEffect(() => {
    const p = parts.current;
    if (!p || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    p.marker.setLatLng([lat, lng]); p.circle.setLatLng([lat, lng]);
    if (radius > 0) p.circle.setRadius(radius);
    if (!p.map.getBounds().contains([lat, lng])) p.map.setView([lat, lng], 17);
  }, [ready, lat, lng, radius]);

  return <div ref={box} className="map" aria-label="Peta area acara. Ketuk peta atau geser pin untuk memindahkan titik." />;
}
