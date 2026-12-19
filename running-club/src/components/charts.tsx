import { useEffect, useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useData } from '../state/data';
import { formatDurationHuman, formatNumber, formatPace, paceUnit, toDisplayDistance, distanceUnit } from '../lib/format';
import type { UnitSystem } from '../lib/types';
import { cx } from './ui';

// Chart rules applied here (from the dataviz method):
// single series → one accent hue, no legend; one y-axis only; thin bars with
// rounded data-ends; recessive grid; hover tooltip on every mark; a table view
// for every chart; text uses ink tokens, never the series colour.

function readVar(name: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v ? `rgb(${v.split(/\s+/).join(',')})` : '#999';
}

export function useChartColors() {
  const { profile } = useData();
  const [c, setC] = useState(() => ({ accent: '#d7262e', run: '#d7262e', walk: '#262626', grid: '#eee', muted: '#999', ink: '#333', surface: '#fff' }));
  useEffect(() => {
    // wait one frame so theme classes have been applied
    const id = requestAnimationFrame(() =>
      setC({
        accent: readVar('--accent'),
        run: readVar('--series-run'),
        walk: readVar('--series-walk'),
        grid: readVar('--line'),
        muted: readVar('--muted'),
        ink: readVar('--ink'),
        surface: readVar('--surface'),
      }),
    );
    return () => cancelAnimationFrame(id);
  }, [profile.theme, profile.accent]);
  return c;
}

export function ChartTooltipBox({ title, rows }: { title: ReactNode; rows: Array<{ label: string; value: ReactNode; swatch?: string }> }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lift">
      <p className="mb-1 font-medium text-ink">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 text-muted">
          {r.swatch && <span className="h-2 w-2 rounded-sm" style={{ background: r.swatch }} />}
          <span>{r.label}</span>
          <span className="tnum ml-auto pl-3 text-ink">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

/** Wrapper adding a chart ⇄ table switch */
export function ChartFrame({ title, controls, table, children, className }: { title: string; controls?: ReactNode; table: ReactNode; children: ReactNode; className?: string }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={cx('card p-5 sm:p-6', className)} aria-label={title}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-medium">{title}</h3>
        <div className="flex items-center gap-2">
          {controls}
          <button type="button" onClick={() => setAsTable((v) => !v)} className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-sunken hover:text-ink">
            {asTable ? 'Ver gráfico' : 'Ver tabla'}
          </button>
        </div>
      </div>
      {asTable ? <div className="max-h-72 overflow-auto">{table}</div> : children}
    </section>
  );
}

export function SimpleTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-line text-left text-xs text-muted">
          {head.map((h, i) => <th key={h} className={cx('py-2 font-medium', i > 0 && 'text-right')}>{h}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-line/60 last:border-0">
            {r.map((c, j) => <td key={j} className={cx('tnum py-2', j > 0 && 'text-right')}>{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export type PeriodMetric = 'distance' | 'time' | 'count';

interface PeriodDatum { key: string; label: string; distanceKm: number; timeMin: number; count: number; avgPace: number | null; start: string; end: string }

export function metricValue(p: PeriodDatum, m: PeriodMetric, u: UnitSystem) {
  if (m === 'distance') return toDisplayDistance(p.distanceKm * 1000, u);
  if (m === 'time') return p.timeMin;
  return p.count;
}

export function metricLabel(v: number, m: PeriodMetric, u: UnitSystem) {
  if (m === 'distance') return `${formatNumber(v, 1)} ${distanceUnit(u)}`;
  if (m === 'time') return formatDurationHuman(v * 60);
  return `${v} ${v === 1 ? 'sesión' : 'sesiones'}`;
}

/** Bars for weekly / monthly periods, one series. */
export function PeriodBars({ data, metric, units, height = 220, highlightLast = true }: { data: PeriodDatum[]; metric: PeriodMetric; units: UnitSystem; height?: number; highlightLast?: boolean }) {
  const c = useChartColors();
  const rows = data.map((p) => ({ ...p, v: metricValue(p, metric, units) }));
  const empty = rows.every((r) => r.v === 0);
  return (
    <div className="relative" style={{ height }}>
      {empty && <p className="absolute inset-0 z-10 flex items-center justify-center text-sm text-muted">Aún no hay actividades en este periodo</p>}
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 4, left: -18, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke={c.grid} strokeDasharray="0" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={8} />
          <YAxis tickLine={false} axisLine={false} width={44} allowDecimals={metric === 'distance'} tickFormatter={(v) => (metric === 'time' ? `${Math.round(v)}′` : formatNumber(v, 0))} />
          <Tooltip
            cursor={{ fill: c.ink, fillOpacity: 0.04 }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <ChartTooltipBox
                  title={payload[0].payload.start === payload[0].payload.end ? payload[0].payload.label : `${payload[0].payload.label}`}
                  rows={[
                    { label: 'Distancia', value: metricLabel(toDisplayDistance(payload[0].payload.distanceKm * 1000, units), 'distance', units) },
                    { label: 'Tiempo', value: formatDurationHuman(payload[0].payload.timeMin * 60) },
                    { label: 'Sesiones', value: payload[0].payload.count },
                    { label: 'Ritmo medio', value: `${formatPace(payload[0].payload.avgPace, units)} ${paceUnit(units)}` },
                  ]}
                />
              ) : null
            }
          />
          <Bar
            dataKey="v"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
            isAnimationActive
            animationDuration={600}
            shape={(props: any) => {
              const { x, y, width, height: h, index } = props;
              if (!h || h <= 0) return <g />;
              const last = highlightLast && index === rows.length - 1;
              const r = Math.min(4, width / 2, h);
              return (
                <path
                  d={`M${x},${y + h} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + width - r},${y} Q${x + width},${y} ${x + width},${y + r} L${x + width},${y + h} Z`}
                  fill={c.accent}
                  fillOpacity={last ? 1 : 0.55}
                />
              );
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Pace per session. Y axis is inverted so that "faster" reads as "up". */
export function PaceLine({ data, units, height = 220 }: { data: Array<{ id: string; label: string; pace: number; distanceKm: number }>; units: UnitSystem; height?: number }) {
  const c = useChartColors();
  if (data.length < 2) {
    return <p className="flex items-center justify-center text-center text-sm text-muted" style={{ height }}>Necesitas al menos dos actividades con distancia para ver la evolución de tu ritmo.</p>;
  }
  const paces = data.map((d) => d.pace);
  const lo = Math.min(...paces);
  const hi = Math.max(...paces);
  const pad = Math.max(10, (hi - lo) * 0.15);
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis
            reversed
            domain={[Math.max(0, lo - pad), hi + pad]}
            tickLine={false}
            axisLine={false}
            width={52}
            tickFormatter={(v) => formatPace(v, units)}
          />
          <Tooltip
            cursor={{ stroke: c.muted, strokeWidth: 1, strokeDasharray: '3 3' }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <ChartTooltipBox
                  title={payload[0].payload.label}
                  rows={[
                    { label: 'Ritmo', value: `${formatPace(payload[0].payload.pace, units)} ${paceUnit(units)}` },
                    { label: 'Distancia', value: `${formatNumber(toDisplayDistance(payload[0].payload.distanceKm * 1000, units), 2)} ${distanceUnit(units)}` },
                  ]}
                />
              ) : null
            }
          />
          <Line type="monotone" dataKey="pace" stroke={c.accent} strokeWidth={2} dot={{ r: 4, fill: c.accent, stroke: c.surface, strokeWidth: 2 }} activeDot={{ r: 6, stroke: c.surface, strokeWidth: 2 }} animationDuration={700} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Running vs walking time: one stacked horizontal bar, legend + direct labels. */
export function RunWalkBar({ runS, walkS, mixedS }: { runS: number; walkS: number; mixedS: number }) {
  const c = useChartColors();
  const total = runS + walkS;
  if (total + mixedS === 0) return <p className="text-sm text-muted">Sin actividad registrada en este periodo.</p>;
  const runPct = total ? (runS / total) * 100 : 0;
  return (
    <div>
      {total > 0 && (
        <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={`Corriendo ${formatDurationHuman(runS)}, caminando ${formatDurationHuman(walkS)}`}>
          {runS > 0 && <div className="h-full rounded-l-full transition-all duration-700" style={{ width: `${runPct}%`, background: c.run, borderTopRightRadius: walkS ? 0 : 999, borderBottomRightRadius: walkS ? 0 : 999 }} title={`Corriendo: ${formatDurationHuman(runS)}`} />}
          {walkS > 0 && <div className="h-full flex-1 rounded-r-full transition-all duration-700" style={{ background: c.walk, borderTopLeftRadius: runS ? 0 : 999, borderBottomLeftRadius: runS ? 0 : 999 }} title={`Caminando: ${formatDurationHuman(walkS)}`} />}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.run }} /> Corriendo <span className="tnum text-muted">{formatDurationHuman(runS)}</span></span>
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.walk }} /> Caminando <span className="tnum text-muted">{formatDurationHuman(walkS)}</span></span>
        {mixedS > 0 && <span className="flex items-center gap-2 text-muted">Combinado sin desglose <span className="tnum">{formatDurationHuman(mixedS)}</span></span>}
      </div>
    </div>
  );
}
