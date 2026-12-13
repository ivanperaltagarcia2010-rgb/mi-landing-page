import { computeSplits, elevationGainLoss, simplifyTrack, trackDistance, trackMovingTime } from './geo';
import { toHHMM, toISODate } from './dates';
import type { Activity, ActivitySource, ActivityType, Profile, TrackPoint } from './types';

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function nowISO(): string {
  return new Date().toISOString();
}

/**
 * Calorie ESTIMATE using the net energy cost of locomotion:
 * running ≈ 1.0 kcal·kg⁻¹·km⁻¹, walking ≈ 0.5 kcal·kg⁻¹·km⁻¹.
 * Returns undefined without body weight: we never guess it.
 */
export function estimateCalories(type: ActivityType, distanceM: number, weightKg?: number): number | undefined {
  if (!weightKg || weightKg <= 0 || distanceM <= 0) return undefined;
  const km = distanceM / 1000;
  const factor = type === 'run' ? 1.0 : type === 'walk' ? 0.5 : 0.75;
  return Math.round(factor * weightKg * km);
}

/** Builds an activity from a recorded / imported GPS track. */
export function activityFromTrack(opts: {
  track: TrackPoint[];
  type: ActivityType;
  source: ActivitySource;
  profile: Profile;
  elapsedTimeS?: number;
  movingTimeS?: number;
  title?: string;
}): Activity {
  const track = simplifyTrack(opts.track, 3);
  const first = new Date(opts.track[0]?.t ?? Date.now());
  const distanceM = trackDistance(opts.track);
  const elapsed = opts.elapsedTimeS ?? (opts.track.length > 1 ? (opts.track[opts.track.length - 1].t - opts.track[0].t) / 1000 : 0);
  const moving = opts.movingTimeS ?? Math.min(elapsed, trackMovingTime(opts.track) || elapsed);
  const elev = elevationGainLoss(opts.track);
  const now = nowISO();
  const kcal = opts.profile.estimateCalories ? estimateCalories(opts.type, distanceM, opts.profile.weightKg) : undefined;
  return {
    id: uid(),
    type: opts.type,
    date: toISODate(first),
    startTime: toHHMM(first),
    title: opts.title,
    distanceM,
    movingTimeS: Math.round(moving),
    elapsedTimeS: Math.round(elapsed),
    elevationGainM: elev ? Math.round(elev.gain) : undefined,
    elevationLossM: elev ? Math.round(elev.loss) : undefined,
    caloriesKcal: kcal,
    caloriesEstimated: kcal != null ? true : undefined,
    splits: computeSplits(opts.track),
    track,
    source: opts.source,
    createdAt: now,
    updatedAt: now,
  };
}

export function defaultTitle(type: ActivityType, startTime: string): string {
  const h = Number(startTime.split(':')[0]);
  const part = h < 6 ? 'nocturna' : h < 12 ? 'matinal' : h < 15 ? 'de mediodía' : h < 21 ? 'de tarde' : 'nocturna';
  if (type === 'run') return `Carrera ${part}`;
  if (type === 'walk') return `Caminata ${part}`;
  return `Sesión combinada ${part}`;
}
