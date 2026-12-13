import { addDays, addMonths, startOfMonth, startOfWeek, today } from './dates';
import { computeRecords, filterActivities, totals, weeklyStreak } from './stats';
import type { Activity, Goal, GoalKind } from './types';

export interface GoalProgress {
  current: number;
  target: number;
  pct: number;
  unit: string;
  done: boolean;
  hint: string;
}

export const GOAL_KIND_LABEL: Record<GoalKind, string> = {
  weekly_sessions: 'Sesiones por semana',
  weekly_distance: 'Distancia semanal (km)',
  monthly_distance: 'Distancia mensual (km)',
  continuous_distance: 'Distancia en una sesión (km)',
  continuous_duration: 'Minutos corriendo seguidos',
  consistency_weeks: 'Semanas seguidas entrenando',
  custom: 'Objetivo personal',
};

export const GOAL_TEMPLATES: Array<Pick<Goal, 'kind' | 'title' | 'target'>> = [
  { kind: 'weekly_sessions', title: 'Recuperar el hábito de correr', target: 3 },
  { kind: 'continuous_duration', title: 'Mejorar mi resistencia: 30 minutos seguidos', target: 30 },
  { kind: 'continuous_distance', title: 'Correr 5 km cómodamente', target: 5 },
  { kind: 'consistency_weeks', title: 'Conseguir continuidad semanal', target: 8 },
  { kind: 'monthly_distance', title: 'Mejorar mi condición cardiovascular', target: 40 },
];

/** Progress is always computed from real, recorded activities. */
export function goalProgress(goal: Goal, acts: Activity[], ref = today()): GoalProgress {
  const running = acts.filter((a) => a.type !== 'walk');
  let current = 0;
  let unit = '';
  let hint = '';
  switch (goal.kind) {
    case 'weekly_sessions': {
      current = filterActivities(acts, { from: startOfWeek(ref), to: addDays(startOfWeek(ref), 6) }).length;
      unit = 'sesiones';
      hint = 'esta semana';
      break;
    }
    case 'weekly_distance': {
      current = totals(filterActivities(acts, { from: startOfWeek(ref), to: addDays(startOfWeek(ref), 6) })).distanceM / 1000;
      unit = 'km';
      hint = 'esta semana';
      break;
    }
    case 'monthly_distance': {
      current = totals(filterActivities(acts, { from: startOfMonth(ref), to: addDays(addMonths(startOfMonth(ref), 1), -1) })).distanceM / 1000;
      unit = 'km';
      hint = 'este mes';
      break;
    }
    case 'continuous_distance': {
      current = Math.max(0, ...running.filter((a) => a.type === 'run').map((a) => a.distanceM / 1000));
      unit = 'km';
      hint = 'tu carrera continua más larga';
      break;
    }
    case 'continuous_duration': {
      const fromRuns = running.filter((a) => a.type === 'run').map((a) => a.movingTimeS / 60);
      const fromSegs = running.flatMap((a) => (a.segments ?? []).filter((s) => s.kind === 'run').map((s) => s.durationS / 60));
      current = Math.max(0, ...fromRuns, ...fromSegs);
      unit = 'min';
      hint = 'tu tramo corriendo más largo';
      break;
    }
    case 'consistency_weeks': {
      current = weeklyStreak(acts, 2, ref);
      unit = 'semanas';
      hint = 'seguidas con 2 o más sesiones';
      break;
    }
    case 'custom': {
      current = goal.done ? 1 : 0;
      return { current, target: 1, pct: current * 100, unit: '', done: Boolean(goal.done), hint: goal.done ? 'Completado' : 'Márcalo cuando lo consigas' };
    }
  }
  const pct = goal.target > 0 ? Math.min(100, (current / goal.target) * 100) : 0;
  return { current, target: goal.target, pct, unit, done: current >= goal.target, hint };
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  date?: string;
  progress?: number;
}

/** Calm, milestone-based achievements derived from real data (no leaderboards, no streak pressure). */
export function achievements(acts: Activity[]): Achievement[] {
  const sorted = [...acts].sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  const cumulative = (predicate: (n: number, km: number, a: Activity) => boolean) => {
    let n = 0, km = 0;
    for (const a of sorted) {
      n++; km += a.distanceM / 1000;
      if (predicate(n, km, a)) return a.date;
    }
    return undefined;
  };
  const totalKm = sorted.reduce((s, a) => s + a.distanceM / 1000, 0);
  const firstWhere = (fn: (a: Activity) => boolean) => sorted.find(fn)?.date;
  const rec = computeRecords(acts.filter((a) => a.type !== 'walk'));
  const streak4 = weeklyStreak(acts, 1) >= 4;

  const list: Array<Omit<Achievement, 'unlocked'> & { unlocked?: boolean }> = [
    { id: 'first', title: 'Primer paso', description: 'Registra tu primera actividad', date: cumulative((n) => n >= 1) },
    { id: 'first-run', title: 'Primera carrera', description: 'Completa tu primera carrera continua', date: firstWhere((a) => a.type === 'run') },
    { id: 'run20', title: '20 minutos seguidos', description: 'Corre 20 minutos sin parar', date: firstWhere((a) => a.type === 'run' && a.movingTimeS >= 1200) },
    { id: 'run30', title: 'Media hora', description: 'Corre 30 minutos sin parar', date: firstWhere((a) => a.type === 'run' && a.movingTimeS >= 1800) },
    { id: '5k', title: 'Primeros 5 km', description: 'Completa 5 km en una sola sesión', date: firstWhere((a) => a.type !== 'walk' && a.distanceM >= 5000) },
    { id: '10k', title: 'Diez kilómetros', description: 'Completa 10 km en una sola sesión', date: firstWhere((a) => a.type !== 'walk' && a.distanceM >= 10000) },
    { id: 's10', title: 'Diez sesiones', description: 'Suma 10 actividades', date: cumulative((n) => n >= 10), progress: Math.min(1, acts.length / 10) },
    { id: 's50', title: 'Cincuenta sesiones', description: 'Suma 50 actividades', date: cumulative((n) => n >= 50), progress: Math.min(1, acts.length / 50) },
    { id: 'k50', title: '50 km', description: 'Acumula 50 km', date: cumulative((_, km) => km >= 50), progress: Math.min(1, totalKm / 50) },
    { id: 'k100', title: '100 km', description: 'Acumula 100 km', date: cumulative((_, km) => km >= 100), progress: Math.min(1, totalKm / 100) },
    { id: 'k500', title: '500 km', description: 'Acumula 500 km', date: cumulative((_, km) => km >= 500), progress: Math.min(1, totalKm / 500) },
    { id: 'weeks4', title: 'Constancia', description: 'Entrena al menos una vez por semana durante 4 semanas seguidas (racha actual)', unlocked: streak4 },
    { id: 'listen', title: 'Escucharte', description: 'Registra una sesión con sensaciones y esfuerzo percibido', date: firstWhere((a) => a.rpe != null && a.feeling != null) },
    { id: 'early', title: 'Madrugador', description: 'Completa una sesión antes de las 8:00', date: firstWhere((a) => a.startTime < '08:00') },
  ];
  if (rec.best5k) list.push({ id: 'pr5k', title: 'Marca en 5 km', description: 'Tienes una marca personal en 5 km registrada', date: rec.best5k.date });
  return list.map((a) => ({ ...a, unlocked: a.unlocked ?? Boolean(a.date) }));
}
