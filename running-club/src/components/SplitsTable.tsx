import type { Split, UnitSystem } from '../lib/types';
import { formatDistance, formatDuration, formatPace, paceUnit, distanceUnit } from '../lib/format';
import { useChartColors } from './charts';

/** Splits with an inline bar per km (longer bar = faster). */
export function SplitsTable({ splits, units }: { splits: Split[]; units: UnitSystem }) {
  const c = useChartColors();
  if (!splits.length) return <p className="text-sm text-muted">No hay parciales: la actividad no llega a 1 km o no tiene datos de recorrido.</p>;
  const paces = splits.map((s) => s.paceSPerKm);
  const fastest = Math.min(...paces);
  const slowest = Math.max(...paces);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-muted">
          <th className="pb-2 font-medium">Km</th>
          <th className="pb-2 font-medium">Ritmo {paceUnit(units)}</th>
          <th className="w-1/2 pb-2" aria-hidden />
          <th className="pb-2 text-right font-medium">Tiempo</th>
        </tr>
      </thead>
      <tbody>
        {splits.map((s) => {
          const w = slowest === fastest ? 100 : 40 + ((slowest - s.paceSPerKm) / (slowest - fastest)) * 60;
          const partial = s.distanceM < 999;
          return (
            <tr key={s.index} className="border-t border-line/60">
              <td className="tnum py-2 text-muted">{partial ? `${formatDistance(s.distanceM, units, 2)} ${distanceUnit(units)}` : s.index}</td>
              <td className="tnum py-2">{formatPace(s.paceSPerKm, units)}</td>
              <td className="py-2 pr-3">
                <div className="h-2 rounded-r" style={{ width: `${w}%`, background: c.accent, opacity: s.paceSPerKm === fastest ? 1 : 0.5 }} />
              </td>
              <td className="tnum py-2 text-right text-muted">{formatDuration(s.timeS)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
