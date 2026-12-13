import type { ActivityType, Feeling, UnitSystem } from './types';

export const KM_PER_MI = 1.609344;
export const M_PER_FT = 0.3048;

export function distanceUnit(u: UnitSystem) {
  return u === 'imperial' ? 'mi' : 'km';
}

/** metres → display number in km or mi */
export function toDisplayDistance(m: number, u: UnitSystem): number {
  return u === 'imperial' ? m / 1000 / KM_PER_MI : m / 1000;
}

export function fromDisplayDistance(v: number, u: UnitSystem): number {
  return u === 'imperial' ? v * KM_PER_MI * 1000 : v * 1000;
}

export function formatDistance(m: number, u: UnitSystem, decimals = 2): string {
  const v = toDisplayDistance(m, u);
  return v.toLocaleString('es-ES', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function formatElevation(m: number | undefined, u: UnitSystem): string {
  if (m == null) return '—';
  return u === 'imperial' ? `${Math.round(m / M_PER_FT)} ft` : `${Math.round(m)} m`;
}

/** seconds → H:MM:SS or M:SS */
export function formatDuration(totalS: number, opts: { forceHours?: boolean } = {}): string {
  if (!Number.isFinite(totalS) || totalS < 0) return '—';
  const s = Math.floor(totalS);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h > 0 || opts.forceHours ? 2 : 1, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 || opts.forceHours ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** seconds → "3 h 20 min" */
export function formatDurationHuman(totalS: number): string {
  if (!Number.isFinite(totalS) || totalS <= 0) return '0 min';
  const h = Math.floor(totalS / 3600);
  const m = Math.round((totalS % 3600) / 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** pace in seconds per km → "5:32" in /km or /mi */
export function formatPace(secPerKm: number | null | undefined, u: UnitSystem): string {
  if (secPerKm == null || !Number.isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return '—';
  const v = u === 'imperial' ? secPerKm * KM_PER_MI : secPerKm;
  const m = Math.floor(v / 60);
  let s = Math.round(v % 60);
  let mm = m;
  if (s === 60) { s = 0; mm += 1; }
  return `${mm}:${String(s).padStart(2, '0')}`;
}

export function paceUnit(u: UnitSystem) {
  return u === 'imperial' ? '/mi' : '/km';
}

export function pace(distanceM: number, timeS: number): number | null {
  if (distanceM < 10 || timeS <= 0) return null;
  return timeS / (distanceM / 1000);
}

/** parse "5:30" or "1:05:30" → seconds. Returns null when invalid. */
export function parseDuration(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(trimmed)) return null;
  const parts = trimmed.split(':').map(Number);
  if (parts.slice(1).some((p) => p >= 60)) return null;
  let s = 0;
  for (const p of parts) s = s * 60 + p;
  if (parts.length === 1) s = parts[0] * 60; // a bare number means minutes
  return s;
}

export function formatNumber(v: number, decimals = 0): string {
  return v.toLocaleString('es-ES', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export const TYPE_LABEL: Record<ActivityType, string> = {
  run: 'Carrera',
  walk: 'Caminata',
  run_walk: 'Carrera + caminata',
};

export const FEELING_LABEL: Record<Feeling, string> = {
  great: 'Excelente',
  good: 'Bien',
  ok: 'Normal',
  tough: 'Exigente',
  bad: 'Mal',
};

export const RPE_LABEL: Record<number, string> = {
  1: 'Muy suave', 2: 'Suave', 3: 'Moderado', 4: 'Algo duro', 5: 'Duro',
  6: 'Duro +', 7: 'Muy duro', 8: 'Muy duro +', 9: 'Casi máximo', 10: 'Máximo',
};
