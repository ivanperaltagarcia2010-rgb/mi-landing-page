import { DEFAULT_SCHOOL, DEFAULT_VACATION, defaultProfile } from '../defaults';
import type { Activity, Profile, RecoveryLog, TrackPoint } from '../types';

let n = 0;
export function act(p: Partial<Activity>): Activity {
  n++;
  return {
    id: 'a' + n, type: 'run', date: '2026-12-01', startTime: '09:00', distanceM: 5000, movingTimeS: 1800, elapsedTimeS: 1900,
    source: 'manual', createdAt: '', updatedAt: '', ...p,
  };
}

export function profile(p: Partial<Profile> = {}): Profile {
  // tablas fijas (fin de semana como días principales) para que los tests no dependan del patrón por defecto
  return { ...defaultProfile(), schoolAvailability: DEFAULT_SCHOOL, vacationAvailability: DEFAULT_VACATION, onboarded: true, ...p };
}

export function rec(p: Partial<RecoveryLog>): RecoveryLog {
  return {
    id: 'r' + ++n, date: '2026-12-13', sleepHours: 8, sleepQuality: 4, fatigue: 2, legHeaviness: 2, soreness: 1, energy: 4, pain: false,
    createdAt: '', updatedAt: '', ...p,
  };
}

/** Straight line heading north at a constant speed (m/s), one point per second */
export function straightTrack(meters: number, speed: number, start = Date.UTC(2026, 11, 1, 9)): TrackPoint[] {
  const pts: TrackPoint[] = [];
  const degPerM = 1 / 111_195;
  const secs = Math.ceil(meters / speed);
  for (let i = 0; i <= secs; i++) pts.push({ lat: 40 + i * speed * degPerM, lon: -3.7, t: start + i * 1000 });
  return pts;
}
