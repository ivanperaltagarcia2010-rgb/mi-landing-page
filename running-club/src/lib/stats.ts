import { addDays, addMonths, formatShortDate, MONTHS, parseISODate, startOfMonth, startOfWeek, today } from './dates';
import { bestEffort } from './geo';
import type { Activity, ActivityType } from './types';

// Every figure in this module is derived from the user's own activities.
// Nothing here invents or pads data: empty input → empty / null output.

export const isRunning = (a: Activity) => a.type === 'run' || a.type === 'run_walk';

export function filterActivities(
  acts: Activity[],
  opts: { from?: string; to?: string; types?: ActivityType[] } = {},
): Activity[] {
  return acts.filter(
    (a) =>
      (!opts.from || a.date >= opts.from) &&
      (!opts.to || a.date <= opts.to) &&
      (!opts.types || opts.types.length === 0 || opts.types.includes(a.type)),
  );
}

export function sortByDateDesc(acts: Activity[]): Activity[] {
  return [...acts].sort((a, b) => (b.date + b.startTime).localeCompare(a.date + a.startTime));
}

export interface Totals {
  count: number;
  distanceM: number;
  movingTimeS: number;
  elevationGainM: number;
  /** distance-weighted average pace (s/km) over activities with distance */
  avgPace: number | null;
}

export function totals(acts: Activity[]): Totals {
  let distanceM = 0, movingTimeS = 0, elevationGainM = 0, paceDist = 0, paceTime = 0;
  for (const a of acts) {
    distanceM += a.distanceM;
    movingTimeS += a.movingTimeS;
    elevationGainM += a.elevationGainM ?? 0;
    if (a.distanceM > 0) { paceDist += a.distanceM; paceTime += a.movingTimeS; }
  }
  return {
    count: acts.length,
    distanceM,
    movingTimeS,
    elevationGainM,
    avgPace: paceDist >= 10 ? paceTime / (paceDist / 1000) : null,
  };
}

/** Time split between running and walking. Combined sessions use their segments when recorded. */
export function runWalkBreakdown(acts: Activity[]): { runS: number; walkS: number; mixedS: number } {
  let runS = 0, walkS = 0, mixedS = 0;
  for (const a of acts) {
    if (a.type === 'run') runS += a.movingTimeS;
    else if (a.type === 'walk') walkS += a.movingTimeS;
    else if (a.segments?.length) {
      for (const s of a.segments) (s.kind === 'run' ? (runS += s.durationS) : (walkS += s.durationS));
    } else mixedS += a.movingTimeS;
  }
  return { runS, walkS, mixedS };
}

export interface PeriodPoint {
  key: string;
  label: string;
  start: string;
  end: string;
  distanceKm: number;
  timeMin: number;
  count: number;
  avgPace: number | null;
}

export function weeklySeries(acts: Activity[], weeks = 12, ref = today()): PeriodPoint[] {
  const first = addDays(startOfWeek(ref), -7 * (weeks - 1));
  const out: PeriodPoint[] = [];
  for (let i = 0; i < weeks; i++) {
    const start = addDays(first, i * 7);
    const end = addDays(start, 6);
    const t = totals(filterActivities(acts, { from: start, to: end }));
    out.push({
      key: start,
      label: formatShortDate(start),
      start, end,
      distanceKm: t.distanceM / 1000,
      timeMin: t.movingTimeS / 60,
      count: t.count,
      avgPace: t.avgPace,
    });
  }
  return out;
}

export function monthlySeries(acts: Activity[], months = 12, ref = today()): PeriodPoint[] {
  const first = addMonths(startOfMonth(ref), -(months - 1));
  const out: PeriodPoint[] = [];
  for (let i = 0; i < months; i++) {
    const start = addMonths(first, i);
    const end = addDays(addMonths(start, 1), -1);
    const t = totals(filterActivities(acts, { from: start, to: end }));
    const d = parseISODate(start);
    out.push({
      key: start,
      label: MONTHS[d.getMonth()].slice(0, 3),
      start, end,
      distanceKm: t.distanceM / 1000,
      timeMin: t.movingTimeS / 60,
      count: t.count,
      avgPace: t.avgPace,
    });
  }
  return out;
}

/** Daily breakdown for the current week (Mon–Sun) */
export function weekDays(acts: Activity[], ref = today()) {
  const start = startOfWeek(ref);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const t = totals(filterActivities(acts, { from: date, to: date }));
    return { date, distanceKm: t.distanceM / 1000, timeMin: t.movingTimeS / 60, count: t.count };
  });
}

export function averagePace(a: Activity): number | null {
  return a.distanceM >= 10 && a.movingTimeS > 0 ? a.movingTimeS / (a.distanceM / 1000) : null;
}

/** Pace evolution: one point per activity that has distance, oldest first. */
export function paceTrend(acts: Activity[]) {
  return [...acts]
    .filter((a) => averagePace(a) != null)
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
    .map((a) => ({ id: a.id, date: a.date, label: formatShortDate(a.date), pace: averagePace(a)!, type: a.type, distanceKm: a.distanceM / 1000 }));
}

// ── Personal records ────────────────────────────────────────────

const effortCache = new WeakMap<Activity, Map<number, number | null>>();

/** Fastest time over `distanceM` inside one activity, using only real recorded data. */
export function activityBestEffort(a: Activity, distanceM: number): number | null {
  let m = effortCache.get(a);
  if (!m) { m = new Map(); effortCache.set(a, m); }
  if (m.has(distanceM)) return m.get(distanceM)!;
  let result: number | null = null;
  if (a.track && a.track.length > 1) {
    result = bestEffort(a.track, distanceM);
  } else if (a.splits?.length) {
    // manual splits: only whole-kilometre splits count
    const full = a.splits.filter((s) => Math.abs(s.distanceM - 1000) < 1);
    const n = Math.round(distanceM / 1000);
    if (Number.isInteger(distanceM / 1000) && full.length >= n) {
      let best = Infinity;
      for (let i = 0; i + n <= full.length; i++) {
        const sum = full.slice(i, i + n).reduce((acc, s) => acc + s.timeS, 0);
        best = Math.min(best, sum);
      }
      result = Number.isFinite(best) ? best : null;
    }
  }
  if (result == null && a.distanceM >= distanceM && a.distanceM <= distanceM * 1.02 && a.movingTimeS > 0) {
    // an activity of (almost exactly) the target distance: its own time, scaled to the exact distance
    result = (a.movingTimeS * distanceM) / a.distanceM;
  }
  m.set(distanceM, result);
  return result;
}

export interface RecordEntry {
  value: number;
  activityId: string;
  date: string;
}

export interface Records {
  bestKm: RecordEntry | null;
  best5k: RecordEntry | null;
  best10k: RecordEntry | null;
  longestDistance: RecordEntry | null;
  longestDuration: RecordEntry | null;
  mostElevation: RecordEntry | null;
}

function minBy(acts: Activity[], fn: (a: Activity) => number | null): RecordEntry | null {
  let best: RecordEntry | null = null;
  for (const a of acts) {
    const v = fn(a);
    if (v != null && v > 0 && (!best || v < best.value)) best = { value: v, activityId: a.id, date: a.date };
  }
  return best;
}
function maxBy(acts: Activity[], fn: (a: Activity) => number | null | undefined): RecordEntry | null {
  let best: RecordEntry | null = null;
  for (const a of acts) {
    const v = fn(a);
    if (v != null && v > 0 && (!best || v > best.value)) best = { value: v, activityId: a.id, date: a.date };
  }
  return best;
}

export function computeRecords(acts: Activity[]): Records {
  return {
    bestKm: minBy(acts, (a) => activityBestEffort(a, 1000)),
    best5k: minBy(acts, (a) => activityBestEffort(a, 5000)),
    best10k: minBy(acts, (a) => activityBestEffort(a, 10000)),
    longestDistance: maxBy(acts, (a) => a.distanceM),
    longestDuration: maxBy(acts, (a) => a.movingTimeS),
    mostElevation: maxBy(acts, (a) => a.elevationGainM),
  };
}

// ── Consistency ─────────────────────────────────────────────────

/** Consecutive weeks (ending this week or last week) with at least `min` sessions. */
export function weeklyStreak(acts: Activity[], min = 1, ref = today()): number {
  const counts = new Map<string, number>();
  for (const a of acts) {
    const w = startOfWeek(a.date);
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  let w = startOfWeek(ref);
  // the current week may still be in progress: don't break the streak because of it
  if ((counts.get(w) ?? 0) < min) w = addDays(w, -7);
  let streak = 0;
  while ((counts.get(w) ?? 0) >= min) { streak++; w = addDays(w, -7); }
  return streak;
}

export interface Comparison {
  current: Totals;
  previous: Totals;
  distancePct: number | null;
  timePct: number | null;
}

function pct(cur: number, prev: number): number | null {
  if (prev <= 0) return null;
  return ((cur - prev) / prev) * 100;
}

export function compareWeeks(acts: Activity[], ref = today()): Comparison {
  const ws = startOfWeek(ref);
  const current = totals(filterActivities(acts, { from: ws, to: addDays(ws, 6) }));
  const previous = totals(filterActivities(acts, { from: addDays(ws, -7), to: addDays(ws, -1) }));
  return { current, previous, distancePct: pct(current.distanceM, previous.distanceM), timePct: pct(current.movingTimeS, previous.movingTimeS) };
}

export function compareMonths(acts: Activity[], ref = today()): Comparison {
  const ms = startOfMonth(ref);
  const current = totals(filterActivities(acts, { from: ms, to: addDays(addMonths(ms, 1), -1) }));
  const prevStart = addMonths(ms, -1);
  const previous = totals(filterActivities(acts, { from: prevStart, to: addDays(ms, -1) }));
  return { current, previous, distancePct: pct(current.distanceM, previous.distanceM), timePct: pct(current.movingTimeS, previous.movingTimeS) };
}

/** Session load = minutes × RPE (session-RPE method). Missing RPE → 4 (moderate) as a neutral assumption. */
export function sessionLoad(a: Activity): number {
  return (a.movingTimeS / 60) * (a.rpe ?? 4);
}
