import type { Split, TrackPoint } from './types';

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres */
export function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Cumulative distance (m) at each point; nothing is counted across a pause (seg). */
export function cumulativeDistances(track: TrackPoint[]): number[] {
  const out: number[] = new Array(track.length).fill(0);
  for (let i = 1; i < track.length; i++) {
    const prev = track[i - 1];
    const cur = track[i];
    const d = cur.seg ? 0 : haversine(prev, cur);
    out[i] = out[i - 1] + d;
  }
  return out;
}

export function trackDistance(track: TrackPoint[]): number {
  const c = cumulativeDistances(track);
  return c.length ? c[c.length - 1] : 0;
}

/** Moving time: sum of intervals between consecutive non-paused points where speed > threshold */
export function trackMovingTime(track: TrackPoint[], minSpeed = 0.5): number {
  let s = 0;
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1];
    const b = track[i];
    if (b.seg) continue;
    const dt = (b.t - a.t) / 1000;
    if (dt <= 0 || dt > 120) continue; // gaps longer than 2 min are treated as stops
    const v = haversine(a, b) / dt;
    if (v >= minSpeed) s += dt;
  }
  return s;
}

/**
 * Elevation gain/loss with a hysteresis threshold to ignore GPS / barometric noise.
 */
export function elevationGainLoss(track: TrackPoint[], threshold = 3): { gain: number; loss: number } | null {
  const eles = track.map((p) => p.ele).filter((e): e is number => typeof e === 'number' && Number.isFinite(e));
  if (eles.length < 2) return null;
  let gain = 0;
  let loss = 0;
  let ref = eles[0];
  for (const e of eles) {
    const d = e - ref;
    if (d >= threshold) { gain += d; ref = e; }
    else if (d <= -threshold) { loss += -d; ref = e; }
  }
  return { gain, loss };
}

/** Time (ms) at which cumulative distance reaches `target`, linearly interpolated. */
function timeAtDistance(cum: number[], target: number, activeMs: number[]): number | null {
  for (let i = 1; i < cum.length; i++) {
    if (cum[i] >= target) {
      const span = cum[i] - cum[i - 1];
      const f = span > 0 ? (target - cum[i - 1]) / span : 0;
      return activeMs[i - 1] + f * (activeMs[i] - activeMs[i - 1]);
    }
  }
  return null;
}

/** Active (non-paused) elapsed ms at each point */
export function activeTimeline(track: TrackPoint[]): number[] {
  const out: number[] = new Array(track.length).fill(0);
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1];
    const b = track[i];
    const dt = b.seg ? 0 : Math.max(0, b.t - a.t);
    out[i] = out[i - 1] + dt;
  }
  return out;
}

export function computeSplits(track: TrackPoint[], splitM = 1000): Split[] {
  if (track.length < 2) return [];
  const cum = cumulativeDistances(track);
  const act = activeTimeline(track);
  const total = cum[cum.length - 1];
  const splits: Split[] = [];
  let prevT = 0;
  let k = 1;
  for (; k * splitM <= total; k++) {
    const t = timeAtDistance(cum, k * splitM, act);
    if (t == null) break;
    const timeS = (t - prevT) / 1000;
    splits.push({ index: k, distanceM: splitM, timeS, paceSPerKm: timeS / (splitM / 1000) });
    prevT = t;
  }
  const rest = total - (k - 1) * splitM;
  if (rest >= 100) {
    const timeS = (act[act.length - 1] - prevT) / 1000;
    if (timeS > 0) splits.push({ index: k, distanceM: rest, timeS, paceSPerKm: timeS / (rest / 1000) });
  }
  return splits;
}

/**
 * Fastest time (s) to cover `distanceM` anywhere inside the track
 * (two-pointer sliding window with interpolation at the window start).
 */
export function bestEffort(track: TrackPoint[], distanceM: number): number | null {
  if (track.length < 2) return null;
  const cum = cumulativeDistances(track);
  const act = activeTimeline(track);
  if (cum[cum.length - 1] < distanceM) return null;
  let best = Infinity;
  let j = 0;
  for (let i = 1; i < cum.length; i++) {
    // advance start j while window still >= distance
    while (j + 1 < i && cum[i] - cum[j + 1] >= distanceM) j++;
    if (cum[i] - cum[j] >= distanceM) {
      // interpolate exact start inside [j, j+1]
      const startD = cum[i] - distanceM;
      const span = cum[j + 1] - cum[j];
      const f = span > 0 ? (startD - cum[j]) / span : 0;
      const startT = act[j] + f * (act[j + 1] - act[j]);
      const dt = (act[i] - startT) / 1000;
      if (dt > 0 && dt < best) best = dt;
    }
  }
  return Number.isFinite(best) ? best : null;
}

/**
 * GPS point acceptance filter used during live tracking.
 * Rejects inaccurate fixes, sub-noise jitter and physically impossible jumps.
 */
export function acceptPoint(prev: TrackPoint | undefined, next: TrackPoint, maxAccuracy = 35): boolean {
  if (next.acc != null && next.acc > maxAccuracy) return false;
  if (!prev) return true;
  const d = haversine(prev, next);
  const dt = (next.t - prev.t) / 1000;
  if (dt <= 0) return false;
  const jitter = Math.max(3, Math.min(10, (next.acc ?? 10) * 0.5));
  if (d < jitter) return false;
  if (d / dt > 12) return false; // > 43 km/h is not running
  return true;
}

/** Down-sampling by minimum spacing; keeps first/last points and pause boundaries. */
export function simplifyTrack(track: TrackPoint[], minSpacingM = 5): TrackPoint[] {
  if (track.length <= 2) return track;
  const out: TrackPoint[] = [track[0]];
  for (let i = 1; i < track.length - 1; i++) {
    const p = track[i];
    const last = out[out.length - 1];
    if (p.seg || track[i + 1]?.seg || haversine(last, p) >= minSpacingM) out.push(p);
  }
  out.push(track[track.length - 1]);
  return out;
}
