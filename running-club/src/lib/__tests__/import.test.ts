// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseGPX, ImportError } from '../importers';
import { activitiesToCSV, parseBackup } from '../exporters';
import { act } from './fixtures';

const gpx = `<?xml version="1.0"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">
<trk><name>Morning Run</name><type>running</type><trkseg>
<trkpt lat="40.0000" lon="-3.7"><ele>600</ele><time>2026-12-01T09:00:00Z</time></trkpt>
<trkpt lat="40.0010" lon="-3.7"><ele>605</ele><time>2026-12-01T09:00:30Z</time></trkpt>
<trkpt lat="40.0020" lon="-3.7"><ele>610</ele><time>2026-12-01T09:01:00Z</time></trkpt>
</trkseg></trk></gpx>`;

describe('import / export', () => {
  it('parses GPX tracks', () => {
    const r = parseGPX(gpx);
    expect(r.track.length).toBe(3);
    expect(r.type).toBe('run');
    expect(r.name).toBe('Morning Run');
    expect(r.track[0].ele).toBe(600);
  });

  it('rejects GPX routes without timestamps', () => {
    expect(() => parseGPX(gpx.replace(/<time>.*?<\/time>/g, ''))).toThrow(ImportError);
  });

  it('CSV escapes and labels calories as estimate', () => {
    const csv = activitiesToCSV([act({ notes: 'hola, "mundo"', caloriesKcal: 300, caloriesEstimated: true })]);
    expect(csv).toContain('calorias_estimadas_kcal');
    expect(csv).toContain('"hola, ""mundo"""');
  });

  it('backup validation', () => {
    expect(() => parseBackup('{"x":1}')).toThrow();
    const b = parseBackup(JSON.stringify({ app: 'running-club', activities: [act({})] }));
    expect(b.activities?.length).toBe(1);
  });
});
