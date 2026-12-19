import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { TrackPoint } from '../lib/types';
import { useChartColors } from './charts';
import { cx } from './ui';

// Mapa base: CARTO "Positron" (claro y discreto) sobre datos de OpenStreetMap.
// Gratis con atribución, sin clave API. Si sus teselas no cargan (red que las
// bloquea, etc.) se cambia automáticamente a las teselas estándar de OpenStreetMap.
const TILES = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';
const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export interface Here {
  lat: number;
  lon: number;
  acc: number;
}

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

export function RouteMap({ track, here, live, className, interactive = true }: { track: TrackPoint[]; here?: Here | null; live?: boolean; className?: string; interactive?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const hereLayer = useRef<L.LayerGroup | null>(null);
  const followed = useRef(true);
  const centered = useRef(false);
  const [lost, setLost] = useState(false);
  const c = useChartColors();
  const follow = live || !track.length; // seguir tu posición en directo o en el mapa de "dónde estoy"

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
    const carto = L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19, subdomains: 'abcd' }).addTo(m);
    let errors = 0;
    let loaded = 0;
    carto.on('tileload', () => { loaded++; });
    carto.on('tileerror', () => {
      errors++;
      if (errors >= 3 && loaded === 0 && m.hasLayer(carto)) {
        m.removeLayer(carto);
        L.tileLayer(OSM_TILES, { attribution: OSM_ATTRIBUTION, maxZoom: 19 }).addTo(m);
      }
    });
    m.setView([40.4168, -3.7038], 13);
    m.on('dragstart', () => { followed.current = false; setLost(true); });
    layer.current = L.layerGroup().addTo(m);
    hereLayer.current = L.layerGroup().addTo(m);
    map.current = m;
    // el mapa se crea a veces dentro de un contenedor que aún cambia de tamaño
    // (animaciones, pantalla del móvil): sin esto se queda gris o descentrado
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    const t = window.setTimeout(() => m.invalidateSize(), 250);
    return () => { ro.disconnect(); window.clearTimeout(t); m.remove(); map.current = null; };
  }, [interactive]);

  // recorrido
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
    if (!here) L.circleMarker([last.lat, last.lon], { radius: live ? 8 : 6, color: c.surface, weight: 3, fillColor: c.accent, fillOpacity: 1 }).addTo(g);
    if (live) {
      if (followed.current && !here) m.setView([last.lat, last.lon], Math.max(m.getZoom(), 16), { animate: true });
    } else if (track.length > 1) {
      m.fitBounds(L.latLngBounds(track.map((p) => [p.lat, p.lon] as [number, number])), { padding: [24, 24] });
    } else {
      m.setView([first.lat, first.lon], 16);
    }
  }, [track, live, c, here]);

  // tu posición actual: punto rojo + círculo de precisión
  useEffect(() => {
    const m = map.current;
    const g = hereLayer.current;
    if (!m || !g) return;
    g.clearLayers();
    if (!here) return;
    const ll: L.LatLngExpression = [here.lat, here.lon];
    if (here.acc > 0 && here.acc < 2000) {
      L.circle(ll, { radius: here.acc, color: c.accent, weight: 1, opacity: 0.5, fillColor: c.accent, fillOpacity: 0.1, interactive: false }).addTo(g);
    }
    L.circleMarker(ll, { radius: 11, stroke: false, fillColor: c.accent, fillOpacity: 0.18, interactive: false }).addTo(g);
    L.circleMarker(ll, { radius: 7, color: '#ffffff', weight: 3, fillColor: c.accent, fillOpacity: 1 }).bindTooltip('Estás aquí').addTo(g);
    if (follow && followed.current) {
      const z = centered.current ? m.getZoom() : 17;
      m.setView(ll, Math.max(z, 16), { animate: centered.current });
      centered.current = true;
    }
  }, [here, c, follow]);

  function recenter() {
    const m = map.current;
    if (!m) return;
    followed.current = true;
    setLost(false);
    const last = track[track.length - 1];
    if (here) m.setView([here.lat, here.lon], Math.max(m.getZoom(), 16), { animate: true });
    else if (last) m.setView([last.lat, last.lon], Math.max(m.getZoom(), 16), { animate: true });
  }

  return (
    <div className={cx('relative z-0 rounded-2xl', className)}>
      <div ref={el} className="h-full w-full overflow-hidden rounded-2xl" role="img" aria-label={here ? 'Mapa con tu posición actual' : 'Mapa del recorrido'} />
      {interactive && (here || live) && (lost || !follow) && (
        <button
          type="button"
          onClick={recenter}
          className="absolute bottom-3 right-3 z-[500] rounded-full bg-surface px-3.5 py-2 text-[13px] font-medium text-ink shadow-soft ring-1 ring-line"
        >
          Centrar en mi posición
        </button>
      )}
    </div>
  );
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
