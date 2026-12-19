import { WEEKDAYS } from '../lib/dates';
import type { DayAvailability } from '../lib/types';
import { cx } from './ui';

type DayKind = 'run' | 'stretch' | 'rest';

const KIND_OPTIONS: Array<{ value: DayKind; label: string }> = [
  { value: 'run', label: 'Correr' },
  { value: 'stretch', label: 'Estirar' },
  { value: 'rest', label: 'Descanso' },
];

export const dayKind = (d: DayAvailability): DayKind => (d.available ? 'run' : d.stretch ? 'stretch' : 'rest');

/** Semana de lunes a domingo: cada día es de correr, de estiramientos o de descanso. */
export function AvailabilityEditor({ value, onChange }: { value: DayAvailability[]; onChange: (v: DayAvailability[]) => void }) {
  const set = (i: number, d: DayAvailability) => onChange(value.map((x, j) => (j === i ? d : x)));
  const setKind = (i: number, k: DayKind) => {
    const d = value[i];
    if (k === 'run') set(i, { available: true, minutes: d.minutes >= 15 ? d.minutes : 30 });
    else set(i, { available: false, minutes: d.minutes, ...(k === 'stretch' ? { stretch: true } : {}) });
  };
  const runCount = value.filter((d) => d.available).length;

  return (
    <div>
      <p className="mb-1 text-sm text-muted" data-testid="run-count">
        <span className="font-medium text-ink">{runCount} {runCount === 1 ? 'día' : 'días'} de carrera</span> a la semana
      </p>
      <div className="divide-y divide-line/70">
        {value.map((d, i) => {
          const k = dayKind(d);
          return (
            <div key={i} className="py-2.5" data-day={i}>
              <div className="flex items-center gap-3">
                <span className={cx('w-20 shrink-0 text-[13px]', k === 'run' ? 'font-medium text-ink' : 'text-muted')}>{WEEKDAYS[i]}</span>
                <div role="radiogroup" aria-label={`Qué haces el ${WEEKDAYS[i].toLowerCase()}`} className="flex flex-1 gap-1 rounded-xl bg-sunken p-1">
                  {KIND_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={k === o.value}
                      onClick={() => setKind(i, o.value)}
                      className={cx(
                        'flex-1 rounded-lg px-2 py-1.5 text-[12.5px] transition-colors',
                        k === o.value
                          ? o.value === 'run'
                            ? 'bg-accent font-medium text-white shadow-soft'
                            : 'bg-surface font-medium text-ink shadow-soft'
                          : 'text-muted hover:text-ink',
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
              {k === 'run' && (
                <div className="mt-2 flex items-center gap-3 pl-[92px]">
                  <input
                    type="range"
                    min={15}
                    max={150}
                    step={5}
                    value={d.minutes}
                    onChange={(e) => set(i, { ...d, minutes: Number(e.target.value) })}
                    className="flex-1"
                    aria-label={`Minutos disponibles el ${WEEKDAYS[i].toLowerCase()}`}
                  />
                  <span className="tnum w-16 text-right text-sm">{d.minutes} min</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
