import type { DayAvailability, Experience, Profile } from './types';

const day = (available: boolean, minutes: number, stretch = false): DayAvailability => ({ available, minutes, ...(stretch ? { stretch } : {}) });
const run = (m: number) => day(true, m);
const rest = () => day(false, 0);
const stretch = () => day(false, 0, true);

/**
 * Semana recomendada según el punto de partida (lunes → domingo).
 *  • Empiezo de cero: 3 días (L · X · V), días alternos para recuperar.
 *  • Vuelvo a correr / integrando el hábito: 4 días (L · X · V · S).
 *  • Corro con regularidad: todos los días marcados; desmarca los que no corras.
 * El domingo es siempre descanso con estiramientos (salvo en "regular",
 * donde también se preselecciona y decides tú).
 */
export function weekPatternFor(experience: Experience, mode: 'school' | 'vacation' = 'school'): DayAvailability[] {
  const extra = mode === 'vacation' ? 10 : 0;
  if (experience === 'new') return [run(30 + extra), rest(), run(30 + extra), rest(), run(30 + extra), rest(), stretch()];
  if (experience === 'returning') return [run(40 + extra), rest(), run(40 + extra), rest(), run(40 + extra), run(60 + extra), stretch()];
  return [run(45 + extra), run(45 + extra), run(45 + extra), run(45 + extra), run(45 + extra), run(60 + extra), run(60 + extra)];
}

export const RUN_DAYS_LABEL: Record<Experience, string> = {
  new: '3 días de carrera (lunes, miércoles y viernes) · domingo descanso con estiramientos',
  returning: '4 días de carrera (lunes, miércoles, viernes y sábado) · domingo descanso con estiramientos',
  regular: 'Todos los días marcados: desmarca los días que no vayas a correr',
};

/** School term: little time on weekdays, weekends are the main running days. */
export const DEFAULT_SCHOOL: DayAvailability[] = [
  day(false, 0), day(true, 30), day(false, 0), day(true, 30), day(false, 0), day(true, 60), day(true, 75),
];

/** Holidays: more availability, so frequency can grow gradually. */
export const DEFAULT_VACATION: DayAvailability[] = [
  day(true, 45), day(true, 45), day(false, 0), day(true, 45), day(true, 45), day(true, 75), day(true, 90),
];

export function defaultProfile(): Profile {
  return {
    name: '',
    experience: 'returning',
    preferredType: 'run_walk',
    preferredTime: 'any',
    schoolAvailability: weekPatternFor('returning', 'school'),
    vacationAvailability: weekPatternFor('returning', 'vacation'),
    vacations: [],
    units: 'metric',
    theme: 'light',
    accent: 'rose', // la paleta es fija (blanco, negro y rojo); se conserva por compatibilidad
    reduceMotion: false,
    estimateCalories: false,
    onboarded: false,
    updatedAt: new Date(0).toISOString(),
  };
}

/** Fills missing keys from older saved profiles */
export function normalizeProfile(p: Partial<Profile> | undefined | null): Profile {
  const d = defaultProfile();
  if (!p) return d;
  return {
    ...d,
    ...p,
    schoolAvailability: p.schoolAvailability?.length === 7 ? p.schoolAvailability : d.schoolAvailability,
    vacationAvailability: p.vacationAvailability?.length === 7 ? p.vacationAvailability : d.vacationAvailability,
    vacations: Array.isArray(p.vacations) ? p.vacations : [],
  };
}
