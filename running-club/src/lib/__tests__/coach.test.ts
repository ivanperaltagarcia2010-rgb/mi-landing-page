import { describe, expect, it } from 'vitest';
import { generateWeekPlan, recommend, currentLevel } from '../coach';
import { act, profile, rec } from './fixtures';

const SAT = '2026-12-12';
const SUN = '2026-12-13';
const WED = '2026-12-09';

describe('coach', () => {
  it('pain always means no running', () => {
    const r = recommend({ profile: profile(), activities: [], recovery: [rec({ date: SUN, pain: true })], date: SUN });
    expect(r.status).toBe('alert');
    expect(r.kind).toBe('rest');
  });

  it('pain flagged in a recent activity also blocks running', () => {
    const r = recommend({ profile: profile(), activities: [act({ date: SAT, pain: true })], recovery: [], date: SUN });
    expect(r.kind).toBe('rest');
  });

  it('fatigue never yields intensity', () => {
    const r = recommend({
      profile: profile({ experience: 'regular' }),
      activities: [act({ date: SAT, rpe: 9 })],
      recovery: [rec({ date: SUN, sleepHours: 5, fatigue: 5, legHeaviness: 5, energy: 1, sleepQuality: 1 })],
      date: SUN,
    });
    expect(r.status).toBe('tired');
    expect(['rest', 'walk']).toContain(r.kind);
    expect(r.intensity === 'rest' || r.intensity === 'very_easy').toBe(true);
  });

  it('respects unavailable days', () => {
    const r = recommend({ profile: profile(), activities: [], recovery: [], date: WED });
    expect(r.kind).toBe('rest');
  });

  it('fits session in available minutes', () => {
    const r = recommend({ profile: profile({ experience: 'regular' }), activities: [], recovery: [], date: SUN, minutesOverride: 20 });
    expect(r.durationMin).toBeLessThanOrEqual(20);
  });

  it('level derives from real continuous running', () => {
    const lvl = currentLevel(profile(), [act({ date: SAT, type: 'run', movingTimeS: 22 * 60, rpe: 5 })], SUN);
    expect(lvl.level).toBe(8);
  });

  it('progresses only after two comfortable sessions', () => {
    const acts = [
      act({ date: '2026-12-10', type: 'run', movingTimeS: 20 * 60, rpe: 5 }),
      act({ date: '2026-12-06', type: 'run', movingTimeS: 20 * 60, rpe: 5 }),
    ];
    const r = recommend({ profile: profile(), activities: acts, recovery: [rec({ date: SUN })], date: SUN, minutesOverride: 60 });
    expect(r.level).toBe(9);
  });

  it('school-term plan centres on weekends and respects availability', () => {
    const { drafts } = generateWeekPlan({ profile: profile(), activities: [], recovery: [], weekStart: '2026-12-14', existing: [], date: '2026-12-13' });
    expect(drafts.length).toBeGreaterThanOrEqual(2);
    const p = profile();
    for (const d of drafts) {
      const wd = (new Date(d.date).getDay() + 6) % 7;
      expect(p.schoolAvailability[wd].available).toBe(true);
      expect(d.targetDurationMin).toBeLessThanOrEqual(p.schoolAvailability[wd].minutes);
    }
    expect(drafts.some((d) => d.date === '2026-12-19' || d.date === '2026-12-20')).toBe(true);
  });

  it('vacation plan adds at most one session over habit', () => {
    const acts = ['2026-11-16', '2026-11-21', '2026-11-23', '2026-11-28', '2026-11-30', '2026-12-05', '2026-12-07', '2026-12-12'].map((d) => act({ date: d }));
    const p = profile({ vacations: [{ id: 'v', start: '2026-12-14', end: '2027-01-07' }] });
    const { drafts } = generateWeekPlan({ profile: p, activities: acts, recovery: [], weekStart: '2026-12-14', existing: [], date: '2026-12-13' });
    expect(drafts.length).toBeLessThanOrEqual(3);
  });
});

describe('coach long run', () => {
  it('long run never exceeds +20 % / +10 min over consolidated level', () => {
    const acts = [
      act({ date: '2026-12-10', type: 'run', movingTimeS: 30 * 60, rpe: 5 }),
      act({ date: '2026-12-06', type: 'run', movingTimeS: 30 * 60, rpe: 5 }),
    ];
    const p = profile({ experience: 'regular' });
    const r = recommend({ profile: p, activities: acts, recovery: [rec({ date: SUN })], date: SUN });
    expect(r.title).toBe('Rodaje largo suave');
    expect(r.durationMin - 10).toBeLessThanOrEqual(36);
  });
});
