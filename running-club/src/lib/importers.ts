import type { ActivityType, TrackPoint } from './types';

export interface ParsedTrack {
  name?: string;
  type?: ActivityType;
  track: TrackPoint[];
  /** totals reported by the device file, when present */
  elapsedTimeS?: number;
  movingTimeS?: number;
}

export class ImportError extends Error {}

function guessType(text?: string): ActivityType | undefined {
  if (!text) return undefined;
  const t = text.toLowerCase();
  if (/walk|hik|camin|senderis|paseo/.test(t)) return 'walk';
  if (/run|carrer|correr|jog|trote/.test(t)) return 'run';
  return undefined;
}

/**
 * GPX 1.0 / 1.1 parser (tracks and routes). Uses the browser DOMParser.
 * Points without a timestamp are rejected: without time there is no pace.
 */
export function parseGPX(xml: string, parser: DOMParser = new DOMParser()): ParsedTrack {
  const doc = parser.parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new ImportError('El archivo no es un GPX válido.');
  const gpx = doc.getElementsByTagName('gpx')[0];
  if (!gpx) throw new ImportError('No se encontró la etiqueta <gpx>.');

  const trk = doc.getElementsByTagName('trk')[0];
  const name = trk?.getElementsByTagName('name')[0]?.textContent?.trim() || doc.getElementsByTagName('name')[0]?.textContent?.trim() || undefined;
  const typeText = trk?.getElementsByTagName('type')[0]?.textContent ?? undefined;

  const track: TrackPoint[] = [];
  const segs = Array.from(doc.getElementsByTagName('trkseg'));
  const groups: Element[][] = segs.length
    ? segs.map((s) => Array.from(s.getElementsByTagName('trkpt')))
    : [Array.from(doc.getElementsByTagName('rtept'))];

  let missingTime = 0;
  groups.forEach((pts, gi) => {
    pts.forEach((p, pi) => {
      const lat = Number(p.getAttribute('lat'));
      const lon = Number(p.getAttribute('lon'));
      const timeText = p.getElementsByTagName('time')[0]?.textContent;
      const eleText = p.getElementsByTagName('ele')[0]?.textContent;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      const t = timeText ? Date.parse(timeText) : NaN;
      if (!Number.isFinite(t)) { missingTime++; return; }
      const ele = eleText != null ? Number(eleText) : undefined;
      track.push({ lat, lon, t, ele: Number.isFinite(ele) ? ele : undefined, seg: gi > 0 && pi === 0 ? true : undefined });
    });
  });

  if (track.length < 2) {
    throw new ImportError(missingTime ? 'El GPX no tiene marcas de tiempo: es una ruta, no una actividad registrada.' : 'El GPX no contiene puntos suficientes.');
  }
  track.sort((a, b) => a.t - b.t);
  return { name, type: guessType(typeText) ?? guessType(name), track };
}

/** FIT (Garmin, Coros, Suunto, Polar…) parser, loaded on demand. */
export async function parseFIT(buffer: ArrayBuffer): Promise<ParsedTrack> {
  const { default: FitParser } = await import('fit-file-parser');
  const parser = new FitParser({ force: true, speedUnit: 'm/s', lengthUnit: 'm', mode: 'list' });
  let data: any;
  try {
    data = await parser.parseAsync(buffer);
  } catch (e) {
    throw new ImportError('No se pudo leer el archivo FIT: ' + String(e));
  }
  const records: any[] = data.records ?? [];
  const track: TrackPoint[] = [];
  for (const r of records) {
    if (typeof r.position_lat !== 'number' || typeof r.position_long !== 'number' || !r.timestamp) continue;
    const t = new Date(r.timestamp).getTime();
    if (!Number.isFinite(t)) continue;
    const ele = typeof r.enhanced_altitude === 'number' ? r.enhanced_altitude : typeof r.altitude === 'number' ? r.altitude : undefined;
    track.push({ lat: r.position_lat, lon: r.position_long, t, ele });
  }
  const session = (data.sessions ?? [])[0] ?? {};
  const sport = String(session.sport ?? data.sports?.[0]?.sport ?? '');
  if (track.length < 2) throw new ImportError('El archivo FIT no contiene posiciones GPS (¿actividad en cinta o interior?).');
  return {
    type: sport === 'walking' || sport === 'hiking' ? 'walk' : sport === 'running' ? 'run' : undefined,
    track,
    elapsedTimeS: typeof session.total_elapsed_time === 'number' ? session.total_elapsed_time : undefined,
    movingTimeS: typeof session.total_timer_time === 'number' ? session.total_timer_time : undefined,
  };
}
