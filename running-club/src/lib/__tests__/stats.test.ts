import { describe, expect, it } from 'vitest';
import { computeRecords, runWalkBreakdown, totals, weeklySeries, weeklyStreak } from '../stats';
import { act, straightTrack } from './fixtures';

describe('stats', () => {
  it('empty input yields empty records, never invented ones', () => {
    const r = computeRecords([]);
    expect(r.bestKm).toBeNull();
    expect(r.best5k).toBeNull();
    expect(totals([]).avgPace).toBeNull();
  });

  it('best 5k only from activities that really cover 5 km', () => {
    const r = computeRecords([act({ distanceM: 4000, movingTimeS: 1200 })]);
    expect(r.best5k).toBeNull();
    const r2 = computeRecords([act({ distanceM: 5050, movingTimeS: 1515 })]);
    expect(Math.round(r2.best5k!.value)).toBe(1500);
  });

  it('best km from track', () => {
    const a = act({ track: straightTrack(2000, 3.333), distanceM: 2000, movingTimeS: 600 });
    expect(Math.round(computeRecords([a]).bestKm!.value)).toBe(300);
  });

  it('weighted average pace', () => {
    const t = totals([act({ distanceM: 1000, movingTimeS: 300 }), act({ distanceM: 3000, movingTimeS: 1200 })]);
    expect(t.avgPace).toBe(375);
  });

  it('run/walk breakdown uses segments', () => {
    const b = runWalkBreakdown([
      act({ type: 'run', movingTimeS: 600 }),
      act({ type: 'walk', movingTimeS: 300 }),
      act({ type: 'run_walk', movingTimeS: 400, segments: [{ kind: 'run', durationS: 300 }, { kind: 'walk', durationS: 100 }] }),
    ]);
    expect(b).toEqual({ runS: 900, walkS: 400, mixedS: 0 });
  });

  it('weekly series and streak', () => {
    const acts = [act({ date: '2026-12-07' }), act({ date: '2026-12-01' }), act({ date: '2026-11-24' })];
    const s = weeklySeries(acts, 3, '2026-12-13');
    expect(s.map((p) => p.count)).toEqual([1, 1, 1]);
    expect(weeklyStreak(acts, 1, '2026-12-13')).toBe(3);
    expect(weeklyStreak(acts, 1, '2026-12-20')).toBe(3); // week in progress doesn't break it
    expect(weeklyStreak(acts, 1, '2026-12-27')).toBe(0);
  });
});
