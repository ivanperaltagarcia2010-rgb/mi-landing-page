import type { DayAvailability, Profile } from './types';

const day = (available: boolean, minutes: number): DayAvailability => ({ available, minutes });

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
    schoolAvailability: DEFAULT_SCHOOL,
    vacationAvailability: DEFAULT_VACATION,
    vacations: [],
    units: 'metric',
    theme: 'light',
    accent: 'rose',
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
