// ───────────────────────────────────────────────────────────────
// Domain model. Everything is stored in metric units (metres,
// seconds, kilograms); conversion happens only at display time.
// ───────────────────────────────────────────────────────────────

export type ActivityType = 'run' | 'walk' | 'run_walk';
export type ActivitySource = 'manual' | 'live' | 'gpx' | 'fit';

export interface TrackPoint {
  lat: number;
  lon: number;
  /** epoch ms */
  t: number;
  ele?: number;
  /** GPS accuracy in metres, when known */
  acc?: number;
  /** First point after a pause: no distance/time is counted from the previous point */
  seg?: boolean;
}

/** One kilometre (or final partial) split */
export interface Split {
  index: number;
  distanceM: number;
  timeS: number;
  /** seconds per km */
  paceSPerKm: number;
  elevationDeltaM?: number;
}

/** Running/walking segment inside a combined session */
export interface Segment {
  kind: 'run' | 'walk';
  durationS: number;
  distanceM?: number;
}

export type Feeling = 'great' | 'good' | 'ok' | 'tough' | 'bad';

export interface Activity {
  id: string;
  type: ActivityType;
  /** YYYY-MM-DD local date */
  date: string;
  /** HH:mm local time */
  startTime: string;
  title?: string;
  distanceM: number;
  movingTimeS: number;
  elapsedTimeS: number;
  elevationGainM?: number;
  elevationLossM?: number;
  /** Always an estimate. `caloriesEstimated` is kept to make it explicit in exports. */
  caloriesKcal?: number;
  caloriesEstimated?: boolean;
  /** Perceived exertion 1-10 (Borg CR10) */
  rpe?: number;
  feeling?: Feeling;
  /** Discomfort / pain reported during the session */
  pain?: boolean;
  notes?: string;
  splits?: Split[];
  segments?: Segment[];
  track?: TrackPoint[];
  source: ActivitySource;
  plannedSessionId?: string;
  createdAt: string;
  updatedAt: string;
}

export type PlannedKind = ActivityType | 'rest' | 'mobility';
export type PlannedStatus = 'planned' | 'completed' | 'skipped';

export interface PlannedSession {
  id: string;
  date: string;
  kind: PlannedKind;
  title: string;
  description?: string;
  targetDurationMin?: number;
  targetDistanceKm?: number;
  status: PlannedStatus;
  activityId?: string;
  /** created by the coach (true) or by the user */
  generated?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecoveryLog {
  id: string;
  date: string;
  sleepHours: number;
  /** 1 (very poor) – 5 (excellent) */
  sleepQuality: number;
  /** 1 (none) – 5 (extreme) */
  fatigue: number;
  /** 1 (light) – 5 (very heavy) */
  legHeaviness: number;
  /** 1 (none) – 5 (strong) */
  soreness: number;
  sorenessArea?: string;
  /** 1 (very low) – 5 (very high) */
  energy: number;
  /** sharp / localised pain that changes how you move */
  pain: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type GoalKind =
  | 'weekly_sessions'
  | 'weekly_distance'
  | 'monthly_distance'
  | 'continuous_distance'
  | 'continuous_duration'
  | 'consistency_weeks'
  | 'custom';

export interface Goal {
  id: string;
  kind: GoalKind;
  title: string;
  /** sessions, km, minutes or weeks depending on kind */
  target: number;
  /** only for weekly goals, used by consistency calculations */
  deadline?: string;
  /** manual completion for custom goals */
  done?: boolean;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type Experience = 'new' | 'returning' | 'regular';
export type UnitSystem = 'metric' | 'imperial';
export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentName = 'rose' | 'sand' | 'sage';

/** Availability for one weekday (0 = Monday … 6 = Sunday) */
export interface DayAvailability {
  /** día de correr */
  available: boolean;
  minutes: number;
  /** si no se corre: día de descanso con estiramientos / movilidad */
  stretch?: boolean;
}

export interface VacationPeriod {
  id: string;
  start: string;
  end: string;
  label?: string;
}

export interface Profile {
  name: string;
  age?: number;
  heightCm?: number;
  /** Only used for the calorie estimate */
  weightKg?: number;
  experience: Experience;
  preferredType: ActivityType;
  /** Preferred session time of day, informative */
  preferredTime?: 'morning' | 'midday' | 'evening' | 'any';
  schoolAvailability: DayAvailability[];
  vacationAvailability: DayAvailability[];
  vacations: VacationPeriod[];
  units: UnitSystem;
  theme: ThemeMode;
  accent: AccentName;
  reduceMotion: boolean;
  estimateCalories: boolean;
  onboarded: boolean;
  updatedAt: string;
}

export interface AppData {
  activities: Activity[];
  planned: PlannedSession[];
  recovery: RecoveryLog[];
  goals: Goal[];
  profile: Profile;
}

export type CollectionName = 'activities' | 'planned' | 'recovery' | 'goals';
