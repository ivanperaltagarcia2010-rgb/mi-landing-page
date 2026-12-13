import { WEEKDAYS } from '../lib/dates';
import type { DayAvailability } from '../lib/types';
import { cx } from './ui';

export function AvailabilityEditor({ value, onChange }: { value: DayAvailability[]; onChange: (v: DayAvailability[]) => void }) {
  const set = (i: number, patch: Partial<DayAvailability>) => onChange(value.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  return (
    <div className="divide-y divide-line/70">
      {value.map((d, i) => (
        <div key={i} className="flex items-center gap-3 py-2.5">
          <button
            type="button"
            onClick={() => set(i, { available: !d.available, minutes: !d.available && d.minutes < 15 ? 30 : d.minutes })}
            aria-pressed={d.available}
            className={cx('w-28 shrink-0 rounded-lg px-3 py-1.5 text-left text-[13px] transition-colors', d.available ? 'bg-accent-soft font-medium text-accent-ink' : 'bg-sunken text-faint line-through decoration-faint/50')}
          >
            {WEEKDAYS[i]}
          </button>
          {d.available ? (
            <>
              <input
                type="range"
                min={15}
                max={150}
                step={5}
                value={d.minutes}
                onChange={(e) => set(i, { minutes: Number(e.target.value) })}
                className="flex-1"
                aria-label={`Minutos disponibles el ${WEEKDAYS[i].toLowerCase()}`}
              />
              <span className="tnum w-16 text-right text-sm">{d.minutes} min</span>
            </>
          ) : (
            <span className="flex-1 text-sm text-faint">Sin disponibilidad</span>
          )}
        </div>
      ))}
    </div>
  );
}
