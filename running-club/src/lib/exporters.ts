import { TYPE_LABEL, FEELING_LABEL } from './format';
import { averagePace } from './stats';
import type { Activity, AppData } from './types';

function csvCell(v: unknown): string {
  if (v == null) return '';
  const s = String(v);
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV with metric units. Calories column is explicitly labelled as an estimate. */
export function activitiesToCSV(acts: Activity[]): string {
  const header = [
    'id', 'fecha', 'hora', 'tipo', 'titulo', 'distancia_km', 'tiempo_movimiento_s', 'tiempo_transcurrido_s',
    'ritmo_medio_min_km', 'desnivel_positivo_m', 'desnivel_negativo_m', 'calorias_estimadas_kcal',
    'esfuerzo_percibido_1_10', 'sensaciones', 'molestias', 'notas', 'origen', 'parciales_km_s',
  ];
  const rows = acts.map((a) => {
    const p = averagePace(a);
    return [
      a.id, a.date, a.startTime, TYPE_LABEL[a.type], a.title ?? '', (a.distanceM / 1000).toFixed(3), a.movingTimeS, a.elapsedTimeS,
      p != null ? `${Math.floor(p / 60)}:${String(Math.round(p % 60)).padStart(2, '0')}` : '',
      a.elevationGainM ?? '', a.elevationLossM ?? '', a.caloriesKcal ?? '', a.rpe ?? '',
      a.feeling ? FEELING_LABEL[a.feeling] : '', a.pain ? 'sí' : '', a.notes ?? '', a.source,
      (a.splits ?? []).map((s) => Math.round(s.timeS)).join(' '),
    ].map(csvCell).join(',');
  });
  return '﻿' + [header.join(','), ...rows].join('\r\n');
}

export function backupToJSON(data: AppData): string {
  return JSON.stringify({ app: 'running-club', version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2);
}

export function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Validates a JSON backup before restoring it */
export function parseBackup(text: string): Partial<AppData> {
  let obj: any;
  try { obj = JSON.parse(text); } catch { throw new Error('El archivo no es un JSON válido.'); }
  if (!obj || obj.app !== 'running-club') throw new Error('Este JSON no es una copia de seguridad de Running Club.');
  const arr = (k: string) => (Array.isArray(obj[k]) ? obj[k] : []);
  const acts = arr('activities').filter((a: any) => a && typeof a.id === 'string' && typeof a.date === 'string' && typeof a.distanceM === 'number');
  return {
    activities: acts,
    planned: arr('planned'),
    recovery: arr('recovery'),
    goals: arr('goals'),
    profile: obj.profile && typeof obj.profile === 'object' ? obj.profile : undefined,
  };
}
