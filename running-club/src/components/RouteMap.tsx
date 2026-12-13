import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { TrackPoint } from '../lib/types';
import { useChartColors } from './charts';
import { cx } from './ui';

// CARTO "Positron" tiles: a quiet, light basemap that suits the palette.
// Free for personal use with attribution; no API key required.
const TILES = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';

/** Splits the track into polylines at pause boundaries */
function toLines(track: TrackPoint[]): L.LatLngExpression[][] {
  const lines: L.LatLngExpression[][] = [];
  let cur: L.LatLngExpression[] = [];
  for (const p of track) {
    if (p.seg && cur.length) { lines.push(cur); cur = []; }
    cur.push([p.lat, p.lon]);
  }
  if (cur.length) lines.push(cur);
  return lines;
}

export function RouteMap({ track, live, className, interactive = true }: { track: TrackPoint[]; live?: boolean; className?: string; interactive?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const followed = useRef(true);
  const c = useChartColors();

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, {
      zoomControl: interactive,
      attributionControl: true,
      dragging: interactive,
      scrollWheelZoom: false,
      touchZoom: interactive,
      doubleClickZoom: interactive,
      boxZoom: false,
      keyboard: interactive,
    });
    L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19, subdomains: 'abcd' }).addTo(m);
    m.setView([40.4168, -3.7038], 13);
    m.on('dragstart', () => { followed.current = false; });
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, [interactive]);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    if (!track.length) return;
    const lines = toLines(track);
    for (const line of lines) {
      L.polyline(line, { color: c.surface, weight: 7, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(g);
      L.polyline(line, { color: c.accent, weight: 4, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(g);
    }
    const first = track[0];
    const last = track[track.length - 1];
    L.circleMarker([first.lat, first.lon], { radius: 6, color: c.surface, weight: 2, fillColor: c.ink, fillOpacity: 1 }).addTo(g);
    L.circleMarker([last.lat, last.lon], { radius: live ? 8 : 6, color: c.surface, weight: 3, fillColor: c.accent, fillOpacity: 1 }).addTo(g);
    if (live) {
      if (followed.current) m.setView([last.lat, last.lon], Math.max(m.getZoom(), 16), { animate: true });
    } else if (track.length > 1) {
      m.fitBounds(L.latLngBounds(track.map((p) => [p.lat, p.lon] as [number, number])), { padding: [24, 24] });
    } else {
      m.setView([first.lat, first.lon], 16);
    }
  }, [track, live, c]);

  return <div ref={el} className={cx('z-0 overflow-hidden rounded-2xl', className)} role="img" aria-label="Mapa del recorrido" />;
}

/** Tiny SVG outline of a route for list thumbnails (no network needed). */
export function RouteSketch({ track, className, stroke }: { track: TrackPoint[]; className?: string; stroke?: string }) {
  if (track.length < 2) return null;
  const step = Math.max(1, Math.floor(track.length / 150));
  const pts = track.filter((_, i) => i % step === 0);
  const lat0 = pts[0].lat;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const xs = pts.map((p) => p.lon * kx);
  const ys = pts.map((p) => -p.lat);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const size = 100;
  const pad = 8;
  const sx = (x: number) => pad + ((x - minX) / span) * (size - 2 * pad) + ((span - (maxX - minX)) / span) * (size - 2 * pad) / 2;
  const sy = (y: number) => pad + ((y - minY) / span) * (size - 2 * pad) + ((span - (maxY - minY)) / span) * (size - 2 * pad) / 2;
  const d = pts.map((_, i) => `${i ? 'L' : 'M'}${sx(xs[i]).toFixed(1)},${sy(ys[i]).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} aria-hidden="true">
      <path d={d} fill="none" stroke={stroke ?? 'currentColor'} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
