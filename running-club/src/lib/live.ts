import { acceptPoint, haversine } from './geo';
import type { ActivityType, Segment, TrackPoint } from './types';

// ───────────────────────────────────────────────────────────────
// Live session engine.
//  • Time is computed from wall-clock timestamps, never by counting
//    ticks, so it stays correct when the browser throttles timers
//    or the screen turns off.
//  • GPS uses navigator.geolocation.watchPosition (high accuracy)
//    with an accuracy / jitter / speed filter (see geo.acceptPoint).
//  • State is saved to localStorage on every change, so a reload or
//    a crash does not lose the session: it can be resumed.
//  • A Screen Wake Lock keeps the display on where supported,
//    because mobile browsers pause GPS for background tabs.
// ───────────────────────────────────────────────────────────────

export type LiveStatus = 'idle' | 'running' | 'paused' | 'finished';
export type GpsState = 'off' | 'requesting' | 'searching' | 'ok' | 'weak' | 'denied' | 'unavailable' | 'error';

export interface LiveState {
  status: LiveStatus;
  type: ActivityType;
  useGps: boolean;
  plannedSessionId?: string;
  startedAt: number | null;
  endedAt: number | null;
  /** active ms accumulated before the current running stretch */
  accMs: number;
  /** wall-clock ms when the current running stretch started */
  runningSince: number | null;
  points: TrackPoint[];
  /** set when the next accepted point must start a new segment (after pause) */
  nextIsSeg: boolean;
  gps: GpsState;
  lastAccuracy: number | null;
  /** última posición conocida (aunque no se esté grabando), para mostrar "dónde estoy" en el mapa */
  here: { lat: number; lon: number; acc: number; t: number } | null;
  /** run/walk segments for combined sessions */
  mode: 'run' | 'walk';
  modeSinceActiveMs: number;
  segments: Segment[];
  wakeLock: 'unsupported' | 'on' | 'off';
}

const KEY = 'rc:live-session';

function initial(): LiveState {
  return {
    status: 'idle', type: 'run', useGps: true, startedAt: null, endedAt: null, accMs: 0, runningSince: null,
    points: [], nextIsSeg: false, gps: 'off', lastAccuracy: null, here: null, mode: 'run', modeSinceActiveMs: 0, segments: [], wakeLock: 'off',
  };
}

export function activeMs(s: LiveState, now = Date.now()): number {
  return s.accMs + (s.status === 'running' && s.runningSince ? now - s.runningSince : 0);
}

export function elapsedMs(s: LiveState, now = Date.now()): number {
  if (!s.startedAt) return 0;
  return (s.endedAt ?? now) - s.startedAt;
}

export function liveDistance(s: LiveState): number {
  let d = 0;
  for (let i = 1; i < s.points.length; i++) if (!s.points[i].seg) d += haversine(s.points[i - 1], s.points[i]);
  return d;
}

/** Pace over the last ~30 s of movement (s/km), or null if there isn't enough data. */
export function currentPace(s: LiveState, now = Date.now(), windowMs = 30_000): number | null {
  if (s.status !== 'running' || s.points.length < 2) return null;
  const last = s.points[s.points.length - 1];
  if (now - last.t > 20_000) return null; // no fresh fix: don't pretend
  let d = 0;
  let t0 = last.t;
  for (let i = s.points.length - 1; i > 0; i--) {
    const p = s.points[i];
    if (p.seg) break;
    if (last.t - s.points[i - 1].t > windowMs) break;
    d += haversine(s.points[i - 1], p);
    t0 = s.points[i - 1].t;
  }
  const dt = (last.t - t0) / 1000;
  if (d < 15 || dt < 5) return null;
  return dt / (d / 1000);
}

type Listener = () => void;

export class LiveTracker {
  private state: LiveState;
  private listeners = new Set<Listener>();
  private watchId: number | null = null;
  private wakeLock: any = null;
  private saveTimer: number | null = null;

  constructor() {
    this.state = LiveTracker.restore() ?? initial();
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  static restore(): LiveState | null {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const s = JSON.parse(raw) as LiveState;
      if (!s || !s.status || s.status === 'idle') return null;
      return { ...s, gps: 'off', wakeLock: 'off' };
    } catch {
      return null;
    }
  }

  get snapshot(): LiveState { return this.state; }

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => { this.listeners.delete(l); };
  };

  private set(patch: Partial<LiveState>, persistNow = false) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
    if (persistNow) this.persist();
    else if (this.saveTimer == null) this.saveTimer = window.setTimeout(() => this.persist(), 1500);
  }

  private persist() {
    if (this.saveTimer != null) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    try {
      if (this.state.status === 'idle') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch {
      /* storage full: keep going in memory */
    }
  }

  /** True when a running/paused session was recovered after a reload */
  get recovered(): boolean {
    return this.state.status === 'running' || this.state.status === 'paused';
  }

  configure(patch: Pick<Partial<LiveState>, 'type' | 'useGps' | 'plannedSessionId'>) {
    if (this.state.status !== 'idle') return;
    this.set(patch);
  }

  start() {
    const now = Date.now();
    this.set({ ...initial(), type: this.state.type, useGps: this.state.useGps, plannedSessionId: this.state.plannedSessionId, gps: this.state.gps, lastAccuracy: this.state.lastAccuracy, here: this.state.here, status: 'running', startedAt: now, runningSince: now, mode: this.state.type === 'walk' ? 'walk' : 'run' }, true);
    if (this.state.useGps) this.startGps();
    this.acquireWakeLock();
  }

  /** Continue a recovered session after reload */
  resumeRecovered() {
    if (this.state.useGps && this.state.status !== 'finished') this.startGps();
    this.acquireWakeLock();
    // While the page was closed the clock kept running (wall-clock based). The next GPS fix is
    // joined to the last one with a straight line, which slightly under-estimates any curves.
    this.set({});
  }

  pause() {
    if (this.state.status !== 'running') return;
    const now = Date.now();
    this.set({ status: 'paused', accMs: activeMs(this.state, now), runningSince: null, nextIsSeg: true }, true);
  }

  resume() {
    if (this.state.status !== 'paused') return;
    this.set({ status: 'running', runningSince: Date.now() }, true);
  }

  switchMode(mode: 'run' | 'walk') {
    const s = this.state;
    if (s.mode === mode || s.status === 'idle' || s.status === 'finished') return;
    const now = activeMs(s);
    const seg: Segment = { kind: s.mode, durationS: Math.round((now - s.modeSinceActiveMs) / 1000) };
    this.set({ mode, modeSinceActiveMs: now, segments: seg.durationS > 0 ? [...s.segments, seg] : s.segments }, true);
  }

  finish() {
    const s = this.state;
    if (s.status !== 'running' && s.status !== 'paused') return;
    const now = Date.now();
    const act = activeMs(s, now);
    const segments = s.type === 'run_walk' ? [...s.segments, { kind: s.mode, durationS: Math.round((act - s.modeSinceActiveMs) / 1000) }].filter((x) => x.durationS > 0) : [];
    this.stopGps();
    this.releaseWakeLock();
    this.set({ status: 'finished', endedAt: now, accMs: act, runningSince: null, segments }, true);
  }

  reset() {
    this.stopGps();
    this.releaseWakeLock();
    this.state = { ...initial(), type: this.state.type, useGps: this.state.useGps, here: this.state.here };
    localStorage.removeItem(KEY);
    this.listeners.forEach((l) => l());
  }

  // ── GPS ──────────────────────────────────────────────────────

  startGps() {
    if (!('geolocation' in navigator)) { this.set({ gps: 'unavailable' }); return; }
    if (!window.isSecureContext) { this.set({ gps: 'unavailable' }); return; }
    if (this.watchId != null) return;
    this.set({ gps: 'requesting' });
    // posición rápida (aunque sea aproximada) para poder enseñarte en el mapa al momento;
    // el seguimiento de alta precisión de abajo la irá afinando
    navigator.geolocation.getCurrentPosition(
      (pos) => { if (!this.state.here) this.setHere(pos); },
      () => undefined,
      { enableHighAccuracy: false, maximumAge: 120_000, timeout: 10_000 },
    );
    this.watchId = navigator.geolocation.watchPosition(this.onPosition, this.onGpsError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 20_000,
    });
  }

  stopGps() {
    if (this.watchId != null) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
    if (this.state.gps !== 'denied' && this.state.gps !== 'unavailable') this.set({ gps: 'off' });
  }

  /** Warm-up fix before starting, so the first point is accurate. */
  probeGps() {
    if (this.state.status !== 'idle' || !this.state.useGps) return;
    this.startGps();
  }
  stopProbe() {
    if (this.state.status === 'idle') this.stopGps();
  }

  private setHere(pos: GeolocationPosition) {
    const { latitude: lat, longitude: lon, accuracy: acc } = pos.coords;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const gps: GpsState = this.state.gps === 'requesting' || this.state.gps === 'off' ? (acc <= 20 ? 'ok' : acc <= 35 ? 'weak' : 'searching') : this.state.gps;
    this.set({ here: { lat, lon, acc, t: pos.timestamp || Date.now() }, gps, lastAccuracy: acc });
  }

  private onPosition = (pos: GeolocationPosition) => {
    const acc = pos.coords.accuracy;
    const gps: GpsState = acc <= 20 ? 'ok' : acc <= 35 ? 'weak' : 'searching';
    this.setHere(pos);
    const s = this.state;
    if (s.status !== 'running') {
      this.set({ gps, lastAccuracy: acc });
      return;
    }
    const p: TrackPoint = {
      lat: pos.coords.latitude,
      lon: pos.coords.longitude,
      t: pos.timestamp || Date.now(),
      acc,
      ele: pos.coords.altitude != null && Number.isFinite(pos.coords.altitude) ? pos.coords.altitude : undefined,
    };
    const prev = s.points[s.points.length - 1];
    if (s.nextIsSeg) {
      if (acc > 35) { this.set({ gps, lastAccuracy: acc }); return; }
      this.set({ gps, lastAccuracy: acc, points: [...s.points, { ...p, seg: s.points.length > 0 ? true : undefined }], nextIsSeg: false });
      return;
    }
    if (acceptPoint(prev, p)) this.set({ gps, lastAccuracy: acc, points: [...s.points, p] });
    else this.set({ gps, lastAccuracy: acc });
  };

  private onGpsError = (err: GeolocationPositionError) => {
    if (err.code === err.PERMISSION_DENIED) { this.stopGps(); this.set({ gps: 'denied' }); }
    else if (err.code === err.POSITION_UNAVAILABLE) this.set({ gps: 'unavailable' });
    else this.set({ gps: 'searching' }); // timeout: keep watching
  };

  // ── Wake Lock ────────────────────────────────────────────────

  private async acquireWakeLock() {
    const nav = navigator as any;
    if (!nav.wakeLock?.request) { this.set({ wakeLock: 'unsupported' }); return; }
    try {
      this.wakeLock = await nav.wakeLock.request('screen');
      this.set({ wakeLock: 'on' });
      this.wakeLock.addEventListener?.('release', () => this.set({ wakeLock: 'off' }));
    } catch {
      this.set({ wakeLock: 'off' });
    }
  }

  private releaseWakeLock() {
    try { this.wakeLock?.release?.(); } catch { /* noop */ }
    this.wakeLock = null;
  }

  private onVisibility = () => {
    const s = this.state;
    if (document.visibilityState === 'visible' && (s.status === 'running' || s.status === 'paused')) {
      this.acquireWakeLock();
      if (s.useGps && this.watchId == null) this.startGps();
    }
  };
}

let singleton: LiveTracker | null = null;
export function getTracker(): LiveTracker {
  if (!singleton) singleton = new LiveTracker();
  return singleton;
}
