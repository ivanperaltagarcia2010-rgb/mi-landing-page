import { describe, expect, it } from 'vitest';
import { acceptPoint, bestEffort, computeSplits, haversine, trackDistance } from '../geo';
import { straightTrack } from './fixtures';

describe('geo', () => {
  it('haversine ~111 km per degree of latitude', () => {
    expect(haversine({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeGreaterThan(111_000);
    expect(haversine({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeLessThan(111_400);
  });

  it('track distance and splits at constant pace', () => {
    const t = straightTrack(3000, 3.333); // 5:00 /km
    expect(trackDistance(t)).toBeGreaterThan(2995);
    const s = computeSplits(t);
    expect(s.length).toBe(3);
    expect(s[0].paceSPerKm).toBeGreaterThan(295);
    expect(s[0].paceSPerKm).toBeLessThan(305);
  });

  it('does not count distance or time across a pause', () => {
    const a = straightTrack(1000, 3.333);
    const b = straightTrack(1000, 3.333, a[a.length - 1].t + 600_000).map((p) => ({ ...p, lat: p.lat + 0.05 }));
    b[0].seg = true;
    const d = trackDistance([...a, ...b]);
    expect(d).toBeLessThan(2100);
    const best = bestEffort([...a, ...b], 2000);
    expect(best).not.toBeNull();
    expect(best!).toBeLessThan(700); // the 10-minute pause is excluded
  });

  it('best effort finds the fast part', () => {
    const slow = straightTrack(1000, 2.5); // 6:40/km
    const fast = straightTrack(1000, 4, slow[slow.length - 1].t + 1000).map((p) => ({ ...p, lat: p.lat + 1000 / 111_195 + 2.5 / 111_195 }));
    const best = bestEffort([...slow, ...fast], 1000)!;
    expect(best).toBeGreaterThan(245);
    expect(best).toBeLessThan(260);
  });

  it('GPS filter rejects inaccurate and impossible points', () => {
    const p = { lat: 40, lon: -3.7, t: 0 };
    expect(acceptPoint(undefined, { ...p, acc: 80 })).toBe(false);
    expect(acceptPoint(p, { lat: 40.001, lon: -3.7, t: 1000, acc: 5 })).toBe(false); // 111 m in 1 s
    expect(acceptPoint(p, { lat: 40.0001, lon: -3.7, t: 4000, acc: 5 })).toBe(true);
  });
});
