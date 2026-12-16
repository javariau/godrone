'use client';
// Peta Leaflet dinamis (OSM tiles). Wrapper client-only untuk react-leaflet.
'use client';
import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, CircleMarker, Polyline } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MAP_CENTER, MAP_BOUNDS } from '@/lib/types';

// ---- icons tanpa aset gambar (divIcon) ----
export function pinIcon(emoji: string, color = '#0e9f6e') {
  return L.divIcon({
    className: '',
    html: `<div style="display:grid;place-items:center;width:30px;height:30px;border-radius:9999px;background:#fff;border:2px solid ${color};font-size:15px;box-shadow:0 1px 4px rgba(0,0,0,.25)">${emoji}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

export function droneIcon(flying: boolean) {
  return L.divIcon({
    className: '',
    html: `<div class="drone-marker${flying ? ' flying' : ''}">🛸</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points.map((p) => L.latLng(p[0], p[1]))), { padding: [40, 40], maxZoom: 16 });
    } else if (points.length === 1) {
      map.setView(points[0], 16);
    }
  }, [JSON.stringify(points), map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export interface MapPoint {
  lat: number;
  lng: number;
  label?: string;
  kind?: 'origin' | 'destination' | 'drone' | 'plain';
  emoji?: string;
  flying?: boolean;
}

export default function LeafletMap({
  points,
  path,
  height = 260,
  pickupPinOnClick,
  initialZoom = 15,
  showBounds = false,
}: {
  points: MapPoint[];
  path?: [number, number][];
  height?: number | string;
  pickupPinOnClick?: (lat: number, lng: number) => void;
  initialZoom?: number;
  showBounds?: boolean;
}) {
  function ClickHandler() {
    const map = useMap();
    useEffect(() => {
      if (!pickupPinOnClick) return;
      const handler = pickupPinOnClick;
      function onClick(e: L.LeafletMouseEvent) {
        handler(e.latlng.lat, e.latlng.lng);
      }
      map.on('click', onClick);
      return () => {
        map.off('click', onClick);
      };
    }, [map, pickupPinOnClick]);
    return null;
  }

  return (
    <div style={{ height }} className="rounded-xl overflow-hidden border border-neutral-200 z-0">
      <MapContainer
        center={MAP_CENTER}
        zoom={initialZoom}
        minZoom={13}
        maxZoom={18}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickHandler />
        <FitBounds points={points.map((p) => [p.lat, p.lng] as [number, number])} />
        {showBounds && (
          <Polyline
            positions={[
              [MAP_BOUNDS[0][0], MAP_BOUNDS[0][1]],
              [MAP_BOUNDS[0][0], MAP_BOUNDS[1][1]],
              [MAP_BOUNDS[1][0], MAP_BOUNDS[1][1]],
              [MAP_BOUNDS[1][0], MAP_BOUNDS[0][1]],
              [MAP_BOUNDS[0][0], MAP_BOUNDS[0][1]],
            ]}
            pathOptions={{ color: '#0e9f6e', weight: 1.5, dashArray: '6 6', opacity: 0.6 }}
          />
        )}
        {path && path.length > 1 && (
          <Polyline positions={path} pathOptions={{ color: '#0e9f6e', weight: 2.5, opacity: 0.75, dashArray: '8 6' }} />
        )}
        {points.map((p, i) => {
          if (p.kind === 'drone') {
            return (
              <Marker key={`d${i}`} position={[p.lat, p.lng]} icon={droneIcon(!!p.flying)} zIndexOffset={1000}>
                {p.label && <Popup>{p.label}</Popup>}
              </Marker>
            );
          }
          if (p.kind === 'destination') {
            return (
              <Marker key={`t${i}`} position={[p.lat, p.lng]} icon={pinIcon(p.emoji || '📍', '#2563eb')} zIndexOffset={500}>
                {p.label && <Popup>{p.label}</Popup>}
              </Marker>
            );
          }
          if (p.kind === 'origin') {
            return (
              <Marker key={`o${i}`} position={[p.lat, p.lng]} icon={pinIcon(p.emoji || '🍽️')} zIndexOffset={500}>
                {p.label && <Popup>{p.label}</Popup>}
              </Marker>
            );
          }
          return (
            <CircleMarker key={`p${i}`} center={[p.lat, p.lng]} radius={6} pathOptions={{ color: '#3388ff', fillColor: '#3388ff', fillOpacity: 0.9 }}>
              {p.label && <Popup>{p.label}</Popup>}
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
