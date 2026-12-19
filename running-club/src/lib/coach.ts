import { addDays, daysBetween, isBetween, startOfWeek, today, weekdayIndex, WEEKDAYS } from './dates';
import { filterActivities, sessionLoad } from './stats';
import type { Activity, DayAvailability, PlannedKind, PlannedSession, Profile, RecoveryLog } from './types';

// ───────────────────────────────────────────────────────────────
// MI ENTRENADOR — rule-based, transparent coaching engine.
//
// Principles enforced in code:
//  • Pain → no running, ever. Suggest rest and, if it persists, a professional.
//  • Fatigue signals → never raise intensity or volume.
//  • Volume grows ≤ ~10 % per week; frequency grows by at most +1 session.
//  • Mostly easy, conversational effort (aerobic base). Gentle quality work
//    only for regular runners who are fresh and consistent, max once a week.
//  • Never asks you to beat your records.
// Every recommendation carries the list of reasons behind it.
// ───────────────────────────────────────────────────────────────

export type CoachStatus = 'fresh' | 'normal' | 'tired' | 'alert' | 'unknown';

export interface Readiness {
  /** 0–100 or null when there is no recent check-in */
  score: number | null;
  log: RecoveryLog | null;
  label: string;
}

export interface LoadInfo {
  acute: number;
  chronicWeekly: number;
  ratio: number | null;
  sessions7: number;
  minutes7: number;
  minutesLastWeek: number;
  minutesThisWeek: number;
  daysSinceLast: number | null;
  consecutiveDays: number;
  lastRpe: number | null;
  recentAvgRpe: number | null;
}

export interface Step {
  label: string;
  detail: string;
}

export interface Recommendation {
  date: string;
  kind: PlannedKind;
  title: string;
  durationMin: number;
  intensity: 'rest' | 'very_easy' | 'easy' | 'easy_strides';
  steps: Step[];
  why: string[];
  cautions: string[];
  status: CoachStatus;
  level: number;
}

// ── Aerobic progression ladder ────────────────────────────────

export interface LadderStep {
  level: number;
  kind: 'walk' | 'run_walk' | 'run';
  runMin: number;
  walkMin: number;
  reps: number;
  /** longest continuous running minutes this step demands */
  continuousRun: number;
  label: string;
}

export const LADDER: LadderStep[] = [
  { level: 0, kind: 'walk', runMin: 0, walkMin: 30, reps: 1, continuousRun: 0, label: 'Caminata activa 30 min' },
  { level: 1, kind: 'run_walk', runMin: 1, walkMin: 2, reps: 8, continuousRun: 1, label: '8 × (1′ correr + 2′ caminar)' },
  { level: 2, kind: 'run_walk', runMin: 2, walkMin: 2, reps: 7, continuousRun: 2, label: '7 × (2′ correr + 2′ caminar)' },
  { level: 3, kind: 'run_walk', runMin: 3, walkMin: 1.5, reps: 6, continuousRun: 3, label: '6 × (3′ correr + 1′30″ caminar)' },
  { level: 4, kind: 'run_walk', runMin: 5, walkMin: 1, reps: 5, continuousRun: 5, label: '5 × (5′ correr + 1′ caminar)' },
  { level: 5, kind: 'run_walk', runMin: 8, walkMin: 1, reps: 3, continuousRun: 8, label: '3 × (8′ correr + 1′ caminar)' },
  { level: 6, kind: 'run_walk', runMin: 10, walkMin: 1, reps: 3, continuousRun: 10, label: '3 × (10′ correr + 1′ caminar)' },
  { level: 7, kind: 'run_walk', runMin: 15, walkMin: 1, reps: 2, continuousRun: 15, label: '2 × (15′ correr + 1′ caminar)' },
  { level: 8, kind: 'run', runMin: 20, walkMin: 0, reps: 1, continuousRun: 20, label: '20′ de carrera continua' },
  { level: 9, kind: 'run', runMin: 25, walkMin: 0, reps: 1, continuousRun: 25, label: '25′ de carrera continua' },
  { level: 10, kind: 'run', runMin: 30, walkMin: 0, reps: 1, continuousRun: 30, label: '30′ de carrera continua' },
  { level: 11, kind: 'run', runMin: 35, walkMin: 0, reps: 1, continuousRun: 35, label: '35′ de carrera continua' },
  { level: 12, kind: 'run', runMin: 40, walkMin: 0, reps: 1, continuousRun: 40, label: '40′ de carrera continua' },
  { level: 13, kind: 'run', runMin: 45, walkMin: 0, reps: 1, continuousRun: 45, label: '45′ de carrera continua' },
  { level: 14, kind: 'run', runMin: 50, walkMin: 0, reps: 1, continuousRun: 50, label: '50′ de carrera continua' },
];

const MAX_LEVEL = LADDER.length - 1;
const ladderMinutes = (s: LadderStep) => (s.kind === 'run' ? s.runMin : (s.runMin + s.walkMin) * s.reps);
const WARMUP = 5;
const COOLDOWN = 5;

// ── Availability ──────────────────────────────────────────────

/** Rutina suave de 15′ para los días de descanso con estiramientos. */
export const STRETCH_ROUTINE: Step[] = [
  { label: '3′ movilidad', detail: 'Círculos de tobillos, rodillas y cadera; balanceos suaves de piernas.' },
  { label: '2′ gemelos', detail: '30″ por pierna contra una pared, rodilla estirada y luego flexionada.' },
  { label: '2′ isquiotibiales', detail: 'Sentado, pierna estirada, inclínate desde la cadera con la espalda larga. 30″ por pierna.' },
  { label: '2′ cuádriceps', detail: 'De pie, talón hacia el glúteo, rodillas juntas. 30″ por pierna.' },
  { label: '2′ flexores de cadera', detail: 'Zancada con la rodilla de atrás apoyada, pelvis hacia delante. 30″ por lado.' },
  { label: '2′ glúteo', detail: 'Tumbado, tobillo sobre la rodilla contraria y acerca la pierna. 30″ por lado.' },
  { label: '2′ respiración', detail: 'Tumbado boca arriba, respiraciones lentas y profundas.' },
];

export function isVacation(profile: Profile, date: string): boolean {
  return profile.vacations.some((v) => isBetween(date, v.start, v.end));
}

export function availabilityFor(profile: Profile, date: string): DayAvailability & { mode: 'school' | 'vacation' } {
  const vac = isVacation(profile, date);
  const table = vac ? profile.vacationAvailability : profile.schoolAvailability;
  const day = table[weekdayIndex(date)] ?? { available: false, minutes: 0 };
  return { ...day, mode: vac ? 'vacation' : 'school' };
}

export function nextAvailableDay(profile: Profile, from: string, maxDays = 14): string | null {
  for (let i = 0; i < maxDays; i++) {
    const d = addDays(from, i);
    const a = availabilityFor(profile, d);
    if (a.available && a.minutes >= 15) return d;
  }
  return null;
}

// ── Readiness & load ─────────────────────────────────────────

export function readinessScore(log: RecoveryLog): number {
  const sleepH = log.sleepHours >= 7 && log.sleepHours <= 9.5 ? 1 : log.sleepHours >= 6 ? 0.6 : log.sleepHours >= 5 ? 0.3 : 0;
  const parts = [
    sleepH * 20,
    ((log.sleepQuality - 1) / 4) * 15,
    ((5 - log.fatigue) / 4) * 20,
    ((5 - log.legHeaviness) / 4) * 15,
    ((5 - log.soreness) / 4) * 15,
    ((log.energy - 1) / 4) * 15,
  ];
  return Math.round(parts.reduce((a, b) => a + b, 0));
}

export function currentReadiness(logs: RecoveryLog[], ref = today()): Readiness {
  const recent = logs
    .filter((l) => l.date <= ref && daysBetween(l.date, ref) <= 1)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!recent) return { score: null, log: null, label: 'Sin registro reciente' };
  const score = readinessScore(recent);
  const label = recent.pain ? 'Dolor registrado' : score >= 75 ? 'Muy buena' : score >= 55 ? 'Buena' : score >= 40 ? 'Justa' : 'Baja';
  return { score, log: recent, label };
}

export function loadInfo(acts: Activity[], ref = today()): LoadInfo {
  const last7 = filterActivities(acts, { from: addDays(ref, -6), to: ref });
  const last28 = filterActivities(acts, { from: addDays(ref, -27), to: ref });
  const acute = last7.reduce((s, a) => s + sessionLoad(a), 0);
  const chronicWeekly = last28.reduce((s, a) => s + sessionLoad(a), 0) / 4;
  const ws = startOfWeek(ref);
  const minutes = (list: Activity[]) => list.reduce((s, a) => s + a.movingTimeS / 60, 0);
  const sorted = [...acts].filter((a) => a.date <= ref).sort((a, b) => (b.date + b.startTime).localeCompare(a.date + a.startTime));
  const last = sorted[0];
  // consecutive days with activity ending today or yesterday
  const days = new Set(acts.map((a) => a.date));
  let consecutive = 0;
  let d = days.has(ref) ? ref : addDays(ref, -1);
  while (days.has(d)) { consecutive++; d = addDays(d, -1); }
  const withRpe = sorted.filter((a) => a.rpe != null).slice(0, 3);
  return {
    acute,
    chronicWeekly,
    // the ratio is meaningless without a base: require ~3 weeks of history
    ratio: chronicWeekly >= 60 && filterActivities(acts, { from: addDays(ref, -27), to: addDays(ref, -14) }).length > 0 ? acute / chronicWeekly : null,
    sessions7: last7.length,
    minutes7: minutes(last7),
    minutesLastWeek: minutes(filterActivities(acts, { from: addDays(ws, -7), to: addDays(ws, -1) })),
    minutesThisWeek: minutes(filterActivities(acts, { from: ws, to: ref })),
    daysSinceLast: last ? daysBetween(last.date, ref) : null,
    consecutiveDays: consecutive,
    lastRpe: last?.rpe ?? null,
    recentAvgRpe: withRpe.length ? withRpe.reduce((s, a) => s + (a.rpe ?? 0), 0) / withRpe.length : null,
  };
}

/** Longest continuous running (minutes) in a set of activities, using only comfortable efforts (RPE ≤ 7 or unknown). */
function continuousRunMinutes(acts: Activity[]): number {
  let best = 0;
  for (const a of acts) {
    if (a.rpe != null && a.rpe > 7) continue;
    if (a.type === 'run') best = Math.max(best, a.movingTimeS / 60);
    else if (a.type === 'run_walk' && a.segments?.length) {
      for (const s of a.segments) if (s.kind === 'run') best = Math.max(best, s.durationS / 60);
    } else if (a.type === 'run_walk') best = Math.max(best, 1); // combined without detail: at least level 1
  }
  return best;
}

function levelForContinuous(min: number): number {
  let lvl = 0;
  for (const s of LADDER) if (s.continuousRun <= min + 0.01 && s.continuousRun > 0) lvl = s.level;
  return lvl;
}

export interface LevelInfo {
  level: number;
  reason: string;
}

/** Current aerobic level, inferred from what the user has actually done. */
export function currentLevel(profile: Profile, acts: Activity[], ref = today()): LevelInfo {
  const recent = filterActivities(acts, { from: addDays(ref, -27), to: ref });
  const recentRunning = recent.filter((a) => a.type !== 'walk');
  if (recentRunning.length) {
    const cont = continuousRunMinutes(recentRunning);
    const lvl = levelForContinuous(cont);
    return { level: Math.max(1, lvl), reason: `Tu tramo continuo más largo y cómodo en las últimas 4 semanas ronda los ${Math.round(cont)} min.` };
  }
  const older = filterActivities(acts, { from: addDays(ref, -120), to: addDays(ref, -28) }).filter((a) => a.type !== 'walk');
  if (older.length) {
    const lvl = Math.max(1, levelForContinuous(continuousRunMinutes(older)) - 3);
    return { level: lvl, reason: 'Hace más de 4 semanas que no corres: retomamos unos pasos por debajo de tu nivel anterior.' };
  }
  const base = profile.experience === 'regular' ? 6 : profile.experience === 'returning' ? 2 : recent.length ? 1 : 0;
  return { level: base, reason: 'Aún no hay carreras registradas: partimos de tu experiencia declarada en el perfil.' };
}

// ── Recommendation ────────────────────────────────────────────

export interface CoachInput {
  profile: Profile;
  activities: Activity[];
  recovery: RecoveryLog[];
  date?: string;
  /** override of available minutes for the day */
  minutesOverride?: number;
}

export function coachStatus(input: CoachInput): { status: CoachStatus; signals: string[]; readiness: Readiness; load: LoadInfo; painRecent: boolean } {
  const ref = input.date ?? today();
  const readiness = currentReadiness(input.recovery, ref);
  const load = loadInfo(input.activities, ref);
  const signals: string[] = [];

  const painActivity = input.activities.find((a) => a.pain && a.date <= ref && daysBetween(a.date, ref) <= 2);
  const painRecent = Boolean(readiness.log?.pain || painActivity);
  if (readiness.log?.pain) signals.push('Has registrado dolor en tu último control de recuperación.');
  if (painActivity) signals.push(`Marcaste molestias en tu sesión del ${painActivity.date.split('-').reverse().slice(0, 2).join('/')}.`);
  if (painRecent) return { status: 'alert', signals, readiness, load, painRecent };

  let tired = 0;
  if (readiness.score != null && readiness.score < 45) { tired += 2; signals.push(`Tu recuperación de hoy es baja (${readiness.score}/100).`); }
  if (readiness.log && readiness.log.sleepHours < 6) { tired += 1; signals.push(`Has dormido ${readiness.log.sleepHours} h.`); }
  if (readiness.log && readiness.log.fatigue >= 4) { tired += 1; signals.push('Fatiga general alta.'); }
  if (readiness.log && readiness.log.legHeaviness >= 4) { tired += 1; signals.push('Piernas pesadas.'); }
  if (load.ratio != null && load.ratio > 1.5) { tired += 2; signals.push('Tu carga de los últimos 7 días es mucho mayor que tu media del mes.'); }
  else if (load.ratio != null && load.ratio > 1.3) { tired += 1; signals.push('Tu carga semanal ha subido rápido respecto a tu media.'); }
  if (load.lastRpe != null && load.lastRpe >= 8 && (load.daysSinceLast ?? 9) <= 1) { tired += 1; signals.push('Tu última sesión fue muy exigente (esfuerzo ≥ 8/10).'); }
  if (load.recentAvgRpe != null && load.recentAvgRpe >= 7.5) { tired += 1; signals.push('Tus últimas sesiones se han sentido duras de media.'); }
  if (load.consecutiveDays >= 4) { tired += 1; signals.push(`Llevas ${load.consecutiveDays} días seguidos entrenando.`); }

  if (tired >= 2) return { status: 'tired', signals, readiness, load, painRecent };
  if (readiness.score != null && readiness.score >= 70 && tired === 0) return { status: 'fresh', signals, readiness, load, painRecent };
  if (readiness.score == null && tired === 0) return { status: 'unknown', signals, readiness, load, painRecent };
  return { status: 'normal', signals, readiness, load, painRecent };
}

function stepsForLadder(s: LadderStep, totalMin: number): Step[] {
  if (s.kind === 'walk') {
    return [
      { label: 'Calentamiento', detail: '5 min caminando muy suave' },
      { label: 'Bloque principal', detail: `${Math.max(10, totalMin - 10)} min a paso ágil, respiración cómoda` },
      { label: 'Vuelta a la calma', detail: '5 min suaves + movilidad de tobillos y caderas' },
    ];
  }
  if (s.kind === 'run_walk') {
    const fmt = (m: number) => (m % 1 ? `${Math.floor(m)}′${Math.round((m % 1) * 60)}″` : `${m}′`);
    return [
      { label: 'Calentamiento', detail: '5 min caminando, aumentando el paso' },
      { label: 'Bloque principal', detail: `${s.reps} × (${fmt(s.runMin)} trote suave + ${fmt(s.walkMin)} caminando)` },
      { label: 'Vuelta a la calma', detail: '5 min caminando + estiramientos suaves' },
    ];
  }
  const main = Math.max(s.runMin, totalMin - WARMUP - COOLDOWN);
  return [
    { label: 'Calentamiento', detail: '5 min caminando o trote muy suave' },
    { label: 'Bloque principal', detail: `${main} min de carrera continua a ritmo conversacional` },
    { label: 'Vuelta a la calma', detail: '5 min caminando + movilidad' },
  ];
}

export function recommend(input: CoachInput): Recommendation {
  const ref = input.date ?? today();
  const { profile, activities } = input;
  const { status, signals, readiness, load } = coachStatus(input);
  const avail = availabilityFor(profile, ref);
  const available = input.minutesOverride ?? (avail.available ? avail.minutes : 0);
  const lvlInfo = currentLevel(profile, activities, ref);
  const why: string[] = [];
  const cautions: string[] = [];
  const base = { date: ref, status, level: lvlInfo.level };

  // 1 ─ Pain: no running.
  if (status === 'alert') {
    return {
      ...base,
      kind: 'rest',
      title: 'Descanso y cuidado',
      durationMin: 0,
      intensity: 'rest',
      steps: [
        { label: 'Hoy', detail: 'No corras. Si te apetece moverte, solo paseo suave si no aumenta la molestia.' },
        { label: 'Observa', detail: 'Anota cómo evoluciona la molestia en tu control de recuperación.' },
      ],
      why: [...signals, 'Entrenar con dolor puede convertir una molestia en una lesión.'],
      cautions: ['Si el dolor persiste más de 3–4 días, cambia tu forma de moverte o es agudo, consulta con un profesional sanitario.'],
    };
  }

  // 2a ─ Día de descanso con estiramientos (elegido en tu semana).
  if (input.minutesOverride == null && !avail.available && avail.stretch) {
    return {
      ...base,
      kind: 'mobility',
      title: 'Descanso y estiramientos',
      durationMin: 15,
      intensity: 'rest',
      steps: STRETCH_ROUTINE,
      why: [
        'Hoy es tu día de descanso: no se corre.',
        'Unos estiramientos suaves ayudan a soltar la musculatura de la semana y a notar cómo está tu cuerpo.',
      ],
      cautions: ['Estira sin rebotes y sin llegar al dolor: tensión agradable, nunca pinchazo.'],
    };
  }

  // 2 ─ Not available today.
  if (available < 15) {
    const next = nextAvailableDay(profile, addDays(ref, 1));
    return {
      ...base,
      kind: 'rest',
      title: 'Día de descanso',
      durationMin: 0,
      intensity: 'rest',
      steps: [{ label: 'Hoy', detail: 'Recupera. Descansar también es entrenar: así se asimila el trabajo hecho.' }],
      why: [
        avail.available ? 'Hoy tienes menos de 15 minutos disponibles.' : `Según tu disponibilidad (${avail.mode === 'vacation' ? 'vacaciones' : 'periodo escolar'}), hoy no es día de entrenamiento.`,
        next ? `Tu próximo día disponible es el ${WEEKDAYS[weekdayIndex(next)].toLowerCase()}.` : 'No hay días disponibles en las próximas dos semanas: revisa tu disponibilidad en el perfil.',
      ],
      cautions: [],
    };
  }

  // 3 ─ Tired: recovery only. Never raise intensity here.
  if (status === 'tired') {
    const dur = Math.min(available, 30);
    const restDay = (readiness.score != null && readiness.score < 35) || load.consecutiveDays >= 4;
    return {
      ...base,
      kind: restDay ? 'rest' : 'walk',
      title: restDay ? 'Descanso completo' : 'Paseo regenerativo',
      durationMin: restDay ? 0 : dur,
      intensity: restDay ? 'rest' : 'very_easy',
      steps: restDay
        ? [{ label: 'Hoy', detail: 'Descanso total. Prioriza dormir bien, hidratarte y comer suficiente.' }]
        : [
            { label: 'Paseo', detail: `${dur} min caminando muy suave, sin mirar el ritmo` },
            { label: 'Movilidad', detail: '5–10 min de movilidad suave de caderas, tobillos y espalda' },
          ],
      why: [...signals, 'Con señales de fatiga, lo que te hace mejorar ahora es recuperar, no sumar.'],
      cautions: ['Hoy no hay intensidad ni volumen extra, aunque te sientas con ganas.'],
    };
  }

  // 4 ─ Run-specific guards.
  const ranYesterday = activities.some((a) => a.type !== 'walk' && a.date === addDays(ref, -1));
  const isNovice = lvlInfo.level <= 7 || profile.experience === 'new';
  why.push(lvlInfo.reason);

  if (ranYesterday && isNovice) {
    const dur = Math.min(available, 35);
    return {
      ...base,
      kind: 'walk',
      title: 'Caminata activa',
      durationMin: dur,
      intensity: 'very_easy',
      steps: stepsForLadder(LADDER[0], dur),
      why: [...why, 'Ayer corriste: mientras construyes la base, alternar días de carrera y de descanso o caminata da tiempo a tendones y articulaciones para adaptarse.'],
      cautions: [],
    };
  }

  // weekly volume guard (~10 % rule), only when there is a base to compare with
  const weeklyCap = load.minutesLastWeek > 0 ? Math.max(load.minutesLastWeek * 1.1, 60) : null;
  if (weeklyCap != null && load.minutesThisWeek >= weeklyCap) {
    const dur = Math.min(available, 30);
    return {
      ...base,
      kind: 'walk',
      title: 'Caminata suave o descanso',
      durationMin: dur,
      intensity: 'very_easy',
      steps: stepsForLadder(LADDER[0], dur),
      why: [...why, `Esta semana ya llevas ${Math.round(load.minutesThisWeek)} min, en el límite de una progresión prudente (≈10 % sobre la semana pasada).`],
      cautions: ['Subir el volumen poco a poco es lo que hace sostenible la mejora.'],
    };
  }

  // 5 ─ Choose the ladder step.
  let level = lvlInfo.level;
  const recentRunning = filterActivities(activities, { from: addDays(ref, -14), to: ref })
    .filter((a) => a.type !== 'walk')
    .sort((a, b) => (b.date + b.startTime).localeCompare(a.date + a.startTime))
    .slice(0, 2);
  const comfortable = recentRunning.length === 2 && recentRunning.every((a) => a.rpe != null && a.rpe <= 6 && !a.pain);
  const hard = recentRunning[0]?.rpe != null && recentRunning[0].rpe! >= 8;
  if (comfortable && (status === 'fresh' || status === 'normal' || status === 'unknown')) {
    level = Math.min(MAX_LEVEL, level + 1);
    why.push('Tus dos últimas sesiones de carrera se sintieron cómodas (esfuerzo ≤ 6/10): puedes dar un pequeño paso adelante.');
  } else if (hard) {
    level = Math.max(1, level - 1);
    why.push('Tu última carrera fue muy exigente: repetimos un escalón más asequible para consolidar.');
  } else if (recentRunning.length) {
    why.push('Consolidamos tu nivel actual antes de progresar.');
  }
  if (status === 'unknown') cautions.push('Registra cómo has dormido y cómo te sientes en Recuperación para afinar esta recomendación.');

  // never exceed available time: step down until it fits
  while (level > 0 && ladderMinutes(LADDER[level]) + WARMUP + COOLDOWN > available) level--;
  const step = LADDER[level];
  let total = step.kind === 'walk' ? Math.min(ladderMinutes(step), available) : ladderMinutes(step) + WARMUP + COOLDOWN;

  // long session on the most available day of the week (weekend in school time)
  const weekMax = Math.max(...(avail.mode === 'vacation' ? profile.vacationAvailability : profile.schoolAvailability).map((d) => (d.available ? d.minutes : 0)));
  const isLongDay = step.kind === 'run' && input.minutesOverride == null && available >= weekMax && available >= total + 10;
  let title = step.kind === 'walk' ? 'Caminata activa' : step.kind === 'run_walk' ? 'Carrera + caminata' : 'Rodaje suave';
  let intensity: Recommendation['intensity'] = step.kind === 'walk' ? 'very_easy' : 'easy';
  let steps = stepsForLadder(step, total);

  if (isLongDay) {
    // build the long run from the consolidated level (never stacked on top of a progression): ≤ +20 % / +10 min
    const baseRun = LADDER[Math.min(lvlInfo.level, level)].runMin;
    const longMain = Math.max(baseRun, Math.min(available - WARMUP - COOLDOWN, Math.round(baseRun * 1.2), baseRun + 10));
    total = longMain + WARMUP + COOLDOWN;
    title = 'Rodaje largo suave';
    steps = [
      { label: 'Calentamiento', detail: '5 min caminando o trote muy suave' },
      { label: 'Bloque principal', detail: `${longMain} min continuos, aún más suave que tus rodajes normales` },
      { label: 'Vuelta a la calma', detail: '5 min caminando + estiramientos' },
    ];
    why.push('Hoy es tu día con más disponibilidad: la sesión algo más larga de la semana es la que más construye la base aeróbica.');
  }

  // gentle quality: only regular runners, fresh, consistent, nothing hard in 4 days, once per week
  const weekActs = filterActivities(activities, { from: startOfWeek(ref), to: ref });
  const hardRecently = filterActivities(activities, { from: addDays(ref, -4), to: ref }).some((a) => (a.rpe ?? 0) >= 7);
  const consistent = filterActivities(activities, { from: addDays(ref, -27), to: ref }).filter((a) => a.type !== 'walk').length >= 8;
  const stridesThisWeek = weekActs.some((a) => /progresiv/i.test(a.title ?? ''));
  if (!isLongDay && status === 'fresh' && step.kind === 'run' && profile.experience === 'regular' && consistent && !hardRecently && !stridesThisWeek) {
    intensity = 'easy_strides';
    title = 'Rodaje suave + progresivos';
    steps = [
      ...steps.slice(0, 2),
      { label: 'Progresivos', detail: '5 × 20″ acelerando suavemente hasta un ritmo ágil (no sprint), recuperando 1′ andando' },
      steps[2],
    ];
    why.push('Estás fresco, eres constante y no has hecho nada exigente en 4 días: unos progresivos suaves mejoran la técnica sin añadir fatiga.');
  }

  why.push(`Tienes ${available} min disponibles hoy.`);
  if (load.daysSinceLast != null && load.daysSinceLast >= 7) {
    cautions.push(`Han pasado ${load.daysSinceLast} días desde tu última sesión: empieza aún más suave de lo habitual.`);
  }
  cautions.push('Ritmo conversacional: deberías poder hablar en frases completas. Si no, camina un poco.');

  return {
    ...base,
    level,
    kind: step.kind,
    title,
    durationMin: Math.round(total),
    intensity,
    steps,
    why: [...signals, ...why],
    cautions,
  };
}

// ── Weekly plan generation ────────────────────────────────────

export interface PlanDraft {
  date: string;
  kind: PlannedKind;
  title: string;
  description: string;
  targetDurationMin: number;
}

/**
 * Generates a week of sessions that fits the user's real availability.
 * School time → weekend-centred. Vacation → one more session than recent habit, at most.
 */
export function generateWeekPlan(input: CoachInput & { weekStart: string; existing: PlannedSession[] }): { drafts: PlanDraft[]; notes: string[] } {
  const { profile, activities, weekStart } = input;
  const ref = input.date ?? today();
  const notes: string[] = [];
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const userDays = new Set(input.existing.filter((p) => !p.generated && days.includes(p.date)).map((p) => p.date));

  const { status } = coachStatus({ ...input, date: ref });
  const lvl = currentLevel(profile, activities, ref);

  // Los días de carrera los eliges tú en tu semana (según tu nivel). El
  // entrenador los respeta, pero con límites de seguridad por experiencia.
  const vacationDays = days.filter((d) => isVacation(profile, d)).length;
  const isVacationWeek = vacationDays >= 4;
  const cap = profile.experience === 'new' ? 3 : profile.experience === 'returning' ? 4 : 6;

  const future = days.filter((d) => d >= ref && !userDays.has(d)).map((d) => ({ date: d, ...availabilityFor(profile, d) }));
  const runDays = future.filter((d) => d.available && d.minutes >= 15);
  const stretchDays = future.filter((d) => !d.available && d.stretch);

  let target = Math.min(runDays.length, cap);
  if (status === 'tired' || status === 'alert') {
    target = Math.max(0, target - 1);
    notes.push('Hemos reducido la semana porque hay señales de fatiga o molestias: un día de carrera pasa a ser caminata suave.');
  }

  // prioridad: días con más tiempo; en empate, los del final de la semana
  const candidates = runDays.slice().sort((a, b) => b.minutes - a.minutes || weekdayIndex(b.date) - weekdayIndex(a.date));
  const avoidConsecutive = lvl.level <= 7 || profile.experience !== 'regular';
  const chosen: typeof candidates = [];
  for (const c of candidates) {
    if (chosen.length >= target) break;
    if (avoidConsecutive && chosen.some((x) => Math.abs(daysBetween(x.date, c.date)) === 1)) continue;
    chosen.push(c);
  }
  // el resto de días marcados para correr: caminata activa (nunca más carga de la cuenta)
  const walkFill = candidates.filter((c) => !chosen.includes(c));
  chosen.sort((a, b) => a.date.localeCompare(b.date));

  const tooMany = runDays.length > cap;
  notes.push(
    `${runDays.length} días marcados para correr${isVacationWeek ? ' (vacaciones)' : ''}: ${chosen.length} de carrera` +
      (walkFill.length ? ` y ${walkFill.length} de caminata activa${tooMany ? ` (con tu experiencia, como mucho ${cap} días de carrera a la semana)` : ' (para no correr días seguidos todavía)'}` : '') +
      (stretchDays.length ? ` · ${stretchDays.length} de estiramientos.` : '.'),
  );
  notes.push(`Nivel de base aeróbica actual: ${lvl.level}/${MAX_LEVEL}. ${lvl.reason}`);

  const longest = chosen.reduce((m, c) => Math.max(m, c.minutes), 0);
  const drafts: PlanDraft[] = [];
  let longAssigned = false;
  for (const c of chosen) {
    let level = status === 'tired' ? Math.max(0, lvl.level - 1) : lvl.level;
    while (level > 0 && ladderMinutes(LADDER[level]) + WARMUP + COOLDOWN > c.minutes) level--;
    const step = LADDER[level];
    const isLong = !longAssigned && c.minutes === longest && step.kind === 'run' && chosen.length >= 2 && c.minutes >= ladderMinutes(step) + 20;
    if (isLong) {
      longAssigned = true;
      const main = Math.max(step.runMin, Math.min(c.minutes - 10, Math.round(step.runMin * 1.2), step.runMin + 10));
      drafts.push({ date: c.date, kind: 'run', title: 'Rodaje largo suave', description: `5′ calentamiento · ${main}′ continuos muy suaves · 5′ vuelta a la calma`, targetDurationMin: main + 10 });
    } else {
      const total = ladderMinutes(step) + (step.kind === 'walk' ? 0 : 10);
      drafts.push({
        date: c.date,
        kind: step.kind,
        title: step.kind === 'walk' ? 'Caminata activa' : step.kind === 'run_walk' ? 'Carrera + caminata' : 'Rodaje suave',
        description: step.kind === 'walk' ? step.label : `5′ calentamiento · ${step.label} · 5′ vuelta a la calma`,
        targetDurationMin: Math.min(total, c.minutes),
      });
    }
  }
  for (const c of walkFill) {
    drafts.push({ date: c.date, kind: 'walk', title: 'Caminata activa', description: 'Caminata a paso ágil, respiración cómoda', targetDurationMin: Math.min(30, c.minutes) });
  }
  for (const c of stretchDays) {
    drafts.push({ date: c.date, kind: 'mobility', title: 'Descanso y estiramientos', description: STRETCH_ROUTINE.map((x) => x.label).join(' · '), targetDurationMin: 15 });
  }
  drafts.sort((a, b) => a.date.localeCompare(b.date));
  if (!drafts.length) notes.push('No hay días de carrera en esta semana según tu perfil (o ya han pasado).');
  return { drafts, notes };
}

export const STATUS_COPY: Record<CoachStatus, { label: string; text: string }> = {
  fresh: { label: 'Fresco', text: 'Tu cuerpo está listo para entrenar.' },
  normal: { label: 'Normal', text: 'Puedes entrenar con normalidad, sin forzar.' },
  tired: { label: 'Fatiga', text: 'Hay señales de fatiga: hoy toca recuperar.' },
  alert: { label: 'Molestias', text: 'Has registrado dolor: hoy no se corre.' },
  unknown: { label: 'Sin datos de hoy', text: 'Registra tu recuperación para una recomendación más precisa.' },
};
