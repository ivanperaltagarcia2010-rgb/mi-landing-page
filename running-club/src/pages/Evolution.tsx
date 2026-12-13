import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../state/data';
import { Card, Delta, EmptyState, Input, PageHeader, SectionTitle, Segmented, Select, Stat, Button } from '../components/ui';
import { ChartFrame, PaceLine, PeriodBars, RunWalkBar, SimpleTable, metricLabel, metricValue, type PeriodMetric } from '../components/charts';
import { ActivityRow } from '../components/ActivityRow';
import { IconAward, IconChart } from '../components/icons';
import { compareMonths, compareWeeks, computeRecords, filterActivities, monthlySeries, paceTrend, runWalkBreakdown, sortByDateDesc, totals, weeklySeries, type Comparison, type RecordEntry } from '../lib/stats';
import { addDays, addMonths, daysBetween, formatShortDate, today } from '../lib/dates';
import { distanceUnit, formatDistance, formatDuration, formatDurationHuman, formatElevation, formatPace, paceUnit } from '../lib/format';
import type { ActivityType, UnitSystem } from '../lib/types';

type Range = '4w' | '3m' | '12m' | 'all' | 'custom';

export default function Evolution() {
  const { activities, profile } = useData();
  const u = profile.units;
  const t = today();
  const [range, setRange] = useState<Range>('3m');
  const [type, setType] = useState<'' | 'running' | ActivityType>('');
  const [from, setFrom] = useState(addMonths(t, -3));
  const [to, setTo] = useState(t);
  const [metric, setMetric] = useState<PeriodMetric>('distance');
  const [shown, setShown] = useState(10);

  const bounds = useMemo(() => {
    if (range === 'custom') return { from, to };
    if (range === '4w') return { from: addDays(t, -27), to: t };
    if (range === '3m') return { from: addMonths(t, -3), to: t };
    if (range === '12m') return { from: addMonths(t, -12), to: t };
    return { from: undefined, to: undefined };
  }, [range, from, to, t]);

  const types: ActivityType[] | undefined = type === 'running' ? ['run', 'run_walk'] : type ? [type] : undefined;
  const list = useMemo(() => filterActivities(activities, { ...bounds, types }), [activities, bounds, type]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = totals(list);
  const rw = runWalkBreakdown(list);
  const runningOnly = list.filter((a) => a.type !== 'walk');
  const runTotals = totals(runningOnly);
  const recs = useMemo(() => computeRecords(type === 'walk' ? list : list.filter((a) => a.type !== 'walk')), [list, type]);
  // walking and running paces are not comparable: unless walks are selected, the trend shows running only
  const pace = useMemo(() => paceTrend(type === 'walk' ? list : list.filter((a) => a.type !== 'walk')), [list, type]);

  const spanDays = bounds.from ? daysBetween(bounds.from, bounds.to ?? t) : activities.length ? daysBetween(activities.reduce((m, a) => (a.date < m ? a.date : m), t), t) : 0;
  const useMonths = spanDays > 120;
  const series = useMemo(
    () => (useMonths ? monthlySeries(list, Math.min(24, Math.max(1, Math.ceil(spanDays / 30.4) + 1)), bounds.to ?? t) : weeklySeries(list, Math.max(1, Math.ceil(spanDays / 7) + 1), bounds.to ?? t)),
    [list, useMonths, spanDays, bounds.to, t],
  );

  const weekCmp = useMemo(() => compareWeeks(filterActivities(activities, { types })), [activities, type]); // eslint-disable-line react-hooks/exhaustive-deps
  const monthCmp = useMemo(() => compareMonths(filterActivities(activities, { types })), [activities, type]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!activities.length) {
    return (
      <>
        <PageHeader eyebrow="Mi evolución" title="Tu progreso" />
        <Card><EmptyState icon={<IconChart size={24} />} title="Sin datos todavía" text="Cuando registres actividades verás aquí tus totales, récords y evolución. Nada se inventa: todo sale de tus sesiones." action={<Link to="/actividad?nueva=1"><Button>Registrar actividad</Button></Link>} /></Card>
      </>
    );
  }

  return (
    <>
      <PageHeader eyebrow="Mi evolución" title="Tu progreso" subtitle="Totales, récords personales y tendencias calculados exclusivamente a partir de tus actividades." />

      <Card className="mb-6 flex flex-wrap items-center gap-3 p-4">
        <Segmented<Range> size="sm" value={range} onChange={setRange} ariaLabel="Periodo" options={[{ value: '4w', label: '4 sem.' }, { value: '3m', label: '3 meses' }, { value: '12m', label: '12 meses' }, { value: 'all', label: 'Todo' }, { value: 'custom', label: 'Fechas' }]} />
        {range === 'custom' && (
          <div className="flex items-center gap-2">
            <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-9 w-auto py-1 text-sm" aria-label="Desde" />
            <span className="text-muted">—</span>
            <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="h-9 w-auto py-1 text-sm" aria-label="Hasta" />
          </div>
        )}
        <Select value={type} onChange={(e) => setType(e.target.value as any)} className="h-9 w-auto py-1 text-sm sm:ml-auto" aria-label="Tipo de actividad">
          <option value="">Todas las actividades</option>
          <option value="running">Carrera y combinada</option>
          <option value="run">Solo carrera</option>
          <option value="walk">Solo caminata</option>
          <option value="run_walk">Solo combinada</option>
        </Select>
      </Card>

      <Card className="p-6 sm:p-7">
        <div className="grid grid-cols-2 gap-x-6 gap-y-7 md:grid-cols-4">
          <Stat label="Distancia total" value={formatDistance(all.distanceM, u, 1)} unit={distanceUnit(u)} hint={`${all.count} actividades`} />
          <Stat label="Tiempo corriendo" value={formatDurationHuman(rw.runS)} hint={rw.mixedS ? `+ ${formatDurationHuman(rw.mixedS)} combinado sin desglose` : `${formatDurationHuman(all.movingTimeS)} en total`} />
          <Stat label="Ritmo medio" value={formatPace(type === 'walk' ? all.avgPace : runTotals.avgPace, u)} unit={paceUnit(u)} hint={type === 'walk' ? 'caminando' : 'carrera y combinada'} />
          <Stat label="Desnivel acumulado" value={list.some((a) => a.elevationGainM != null) ? formatElevation(all.elevationGainM, u) : '—'} hint={list.some((a) => a.elevationGainM != null) ? undefined : 'sin datos de desnivel'} />
        </div>
        <div className="mt-7 border-t border-line/70 pt-5">
          <RunWalkBar {...rw} />
        </div>
      </Card>

      <section className="mt-6">
        <SectionTitle>Récords personales</SectionTitle>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <RecordCard label="Mejor kilómetro" rec={recs.bestKm} fmt={(v) => formatDuration(v)} empty="Necesitas una actividad de al menos 1 km con recorrido o parciales." />
          <RecordCard label="Mejor 5 km" rec={recs.best5k} fmt={(v) => formatDuration(v)} empty="Aparecerá cuando registres una sesión de 5 km con datos suficientes." />
          <RecordCard label="Mejor 10 km" rec={recs.best10k} fmt={(v) => formatDuration(v)} empty="Aparecerá cuando registres 10 km con datos suficientes." />
          <RecordCard label="Mayor distancia" rec={recs.longestDistance} fmt={(v) => `${formatDistance(v, u)} ${distanceUnit(u)}`} />
          <RecordCard label="Sesión más larga" rec={recs.longestDuration} fmt={(v) => formatDuration(v)} />
          <RecordCard label="Mayor desnivel" rec={recs.mostElevation} fmt={(v) => formatElevation(v, u)} empty="Sin datos de desnivel." />
        </div>
        <p className="mt-2 text-xs text-muted">Los récords son una referencia de tu progreso, no un objetivo en cada salida. La mayoría de tus sesiones deberían ser suaves.</p>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <ChartFrame
          title={useMonths ? 'Volumen mensual' : 'Volumen semanal'}
          controls={<Segmented size="sm" value={metric} onChange={setMetric} ariaLabel="Métrica" options={[{ value: 'distance', label: 'Dist.' }, { value: 'time', label: 'Tiempo' }, { value: 'count', label: 'Sesiones' }]} />}
          table={<SimpleTable head={[useMonths ? 'Mes' : 'Semana', 'Valor']} rows={series.map((p) => [p.label, metricLabel(metricValue(p, metric, u), metric, u)])} />}
        >
          <PeriodBars data={series} metric={metric} units={u} />
        </ChartFrame>
        <ChartFrame title={type === 'walk' ? 'Evolución del ritmo · caminata' : 'Evolución del ritmo · carrera'} table={<SimpleTable head={['Fecha', `Ritmo ${paceUnit(u)}`, 'Distancia']} rows={pace.map((p) => [p.label, formatPace(p.pace, u), `${formatDistance(p.distanceKm * 1000, u)} ${distanceUnit(u)}`])} />}>
          <PaceLine data={pace} units={u} />
          <p className="mt-2 text-xs text-muted">Cada punto es una sesión. Más arriba = más rápido. El ritmo depende del tipo de sesión: compara sesiones parecidas.</p>
        </ChartFrame>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <CompareCard title="Esta semana vs. la anterior" cmp={weekCmp} u={u} />
        <CompareCard title="Este mes vs. el anterior" cmp={monthCmp} u={u} />
      </div>

      <Card className="mt-6 p-3 sm:p-4">
        <div className="px-2 pt-1"><SectionTitle>Historial en el periodo · {list.length}</SectionTitle></div>
        {sortByDateDesc(list).slice(0, shown).map((a) => <ActivityRow key={a.id} a={a} units={u} />)}
        {!list.length && <p className="px-3 py-6 text-sm text-muted">No hay actividades en este periodo.</p>}
        {list.length > shown && <div className="p-2"><Button variant="ghost" className="w-full" onClick={() => setShown((s) => s + 20)}>Ver más</Button></div>}
      </Card>
    </>
  );
}

function RecordCard({ label, rec, fmt, empty }: { label: string; rec: RecordEntry | null; fmt: (v: number) => string; empty?: string }) {
  const inner = (
    <>
      <div className="flex items-center gap-2 text-muted"><IconAward size={16} /><p className="eyebrow">{label}</p></div>
      {rec ? (
        <>
          <p className="tnum mt-2 text-2xl font-light">{fmt(rec.value)}</p>
          <p className="mt-0.5 text-xs text-muted">{formatShortDate(rec.date)}</p>
        </>
      ) : (
        <p className="mt-2 text-xs text-muted">{empty ?? 'Sin datos.'}</p>
      )}
    </>
  );
  return rec ? (
    <Link to={`/actividad/${rec.activityId}`} className="card block p-4 transition-shadow hover:shadow-lift">{inner}</Link>
  ) : (
    <div className="card p-4">{inner}</div>
  );
}

function CompareCard({ title, cmp, u }: { title: string; cmp: Comparison; u: UnitSystem }) {
  const paceDelta = cmp.current.avgPace && cmp.previous.avgPace ? ((cmp.current.avgPace - cmp.previous.avgPace) / cmp.previous.avgPace) * 100 : null;
  const rows: Array<[string, string, string, React.ReactNode]> = [
    ['Distancia', `${formatDistance(cmp.current.distanceM, u, 1)} ${distanceUnit(u)}`, `${formatDistance(cmp.previous.distanceM, u, 1)}`, <Delta pct={cmp.distancePct} />],
    ['Tiempo', formatDurationHuman(cmp.current.movingTimeS), formatDurationHuman(cmp.previous.movingTimeS), <Delta pct={cmp.timePct} />],
    ['Sesiones', String(cmp.current.count), String(cmp.previous.count), <span className="tnum text-muted">{cmp.current.count - cmp.previous.count >= 0 ? '+' : ''}{cmp.current.count - cmp.previous.count}</span>],
    ['Ritmo medio', formatPace(cmp.current.avgPace, u), formatPace(cmp.previous.avgPace, u), <Delta pct={paceDelta} invert />],
  ];
  return (
    <Card className="p-6">
      <h3 className="mb-3 text-[15px] font-medium">{title}</h3>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-muted"><th className="pb-2 font-medium" /><th className="pb-2 text-right font-medium">Actual</th><th className="pb-2 text-right font-medium">Anterior</th><th className="pb-2 text-right font-medium">Cambio</th></tr></thead>
        <tbody>
          {rows.map(([l, c, p, d]) => (
            <tr key={l} className="border-t border-line/60"><td className="py-2 text-muted">{l}</td><td className="tnum py-2 text-right">{c}</td><td className="tnum py-2 text-right text-muted">{p}</td><td className="py-2 text-right text-xs">{d}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-muted">El periodo actual aún está en curso.</p>
    </Card>
  );
}
