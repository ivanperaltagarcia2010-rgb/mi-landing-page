import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../state/data';
import { Badge, Button, Card, Delta, EmptyState, SectionTitle, Segmented, Stat, cx } from '../components/ui';
import { ChartFrame, PaceLine, PeriodBars, RunWalkBar, SimpleTable, metricLabel, metricValue, type PeriodMetric } from '../components/charts';
import { ActivityRow } from '../components/ActivityRow';
import { IconChevronRight, IconPlay, IconPlus, IconUpload, IconRun } from '../components/icons';
import { compareWeeks, filterActivities, monthlySeries, paceTrend, runWalkBreakdown, sortByDateDesc, weekDays, weeklySeries } from '../lib/stats';
import { addDays, formatLongDate, relativeDay, startOfWeek, today, WEEKDAYS_SHORT, parseISODate } from '../lib/dates';
import { distanceUnit, formatDistance, formatDurationHuman, formatPace, paceUnit, TYPE_LABEL } from '../lib/format';
import { nextAvailableDay, recommend, STATUS_COPY } from '../lib/coach';

function greeting() {
  const h = new Date().getHours();
  return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
}

export default function Dashboard() {
  const { activities, planned, recovery, profile } = useData();
  const u = profile.units;
  const t = today();
  const [weekMetric, setWeekMetric] = useState<PeriodMetric>('distance');
  const [monthMetric, setMonthMetric] = useState<PeriodMetric>('distance');

  const week = useMemo(() => compareWeeks(activities), [activities]);
  const weekActs = useMemo(() => filterActivities(activities, { from: startOfWeek(t), to: addDays(startOfWeek(t), 6) }), [activities, t]);
  const breakdown = useMemo(() => runWalkBreakdown(weekActs), [weekActs]);
  const weekly = useMemo(() => weeklySeries(activities, 12), [activities]);
  const monthly = useMemo(() => monthlySeries(activities, 12), [activities]);
  const days = useMemo(() => weekDays(activities), [activities]);
  const pace = useMemo(() => paceTrend(activities.filter((a) => a.type !== 'walk')).slice(-12), [activities]);
  const recent = useMemo(() => sortByDateDesc(activities).slice(0, 4), [activities]);

  // Next recommended session: the calendar comes first, then the coach.
  const nextPlanned = useMemo(
    () => planned.filter((p) => p.status === 'planned' && p.date >= t && p.kind !== 'rest').sort((a, b) => a.date.localeCompare(b.date))[0],
    [planned, t],
  );
  const coachDay = useMemo(() => {
    const doneToday = activities.some((a) => a.date === t);
    return nextAvailableDay(profile, doneToday ? addDays(t, 1) : t) ?? t;
  }, [profile, activities, t]);
  const rec = useMemo(() => recommend({ profile, activities, recovery, date: coachDay }), [profile, activities, recovery, coachDay]);

  if (!activities.length) {
    return (
      <>
        <Header name={profile.name} />
        <Card className="overflow-hidden">
          <EmptyState
            icon={<IconRun size={26} />}
            title="Tu historia empieza aquí"
            text="Todavía no hay actividades. Las estadísticas, gráficos y récords se construirán solo con tus datos reales."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link to="/entrenar"><Button icon={<IconPlay size={18} />}>Empezar a entrenar</Button></Link>
                <Link to="/actividad?nueva=1"><Button variant="secondary" icon={<IconPlus size={18} />}>Registrar manualmente</Button></Link>
                <Link to="/actividad?importar=1"><Button variant="secondary" icon={<IconUpload size={18} />}>Importar GPX/FIT</Button></Link>
              </div>
            }
          />
        </Card>
        <NextCard rec={rec} nextPlanned={nextPlanned} coachDay={coachDay} />
      </>
    );
  }

  return (
    <>
      <Header name={profile.name} />

      {/* Week summary */}
      <Card className="p-5 sm:p-7 animate-fade-up">
        <div className="mb-5 flex items-center justify-between">
          <SectionTitle>Esta semana</SectionTitle>
          <span className="text-xs text-muted">vs. semana anterior</span>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
          <Stat label="Distancia" value={formatDistance(week.current.distanceM, u, 1)} unit={distanceUnit(u)} hint={<Delta pct={week.distancePct} />} />
          <Stat label="Tiempo" value={formatDurationHuman(week.current.movingTimeS)} hint={<Delta pct={week.timePct} />} />
          <Stat label="Entrenamientos" value={week.current.count} hint={<span>{week.previous.count} la semana pasada</span>} />
          <Stat
            label="Ritmo medio"
            value={formatPace(week.current.avgPace, u)}
            unit={paceUnit(u)}
            hint={week.current.avgPace && week.previous.avgPace ? <Delta pct={((week.current.avgPace - week.previous.avgPace) / week.previous.avgPace) * 100} invert /> : <span className="text-faint">—</span>}
          />
        </div>
        <div className="mt-7 grid grid-cols-7 gap-1.5 sm:gap-2" aria-label="Días de la semana">
          {days.map((d, i) => {
            const plan = planned.find((p) => p.date === d.date && p.kind !== 'rest');
            const isToday = d.date === t;
            return (
              <div key={d.date} className={cx('flex flex-col items-center gap-1.5 rounded-xl py-2.5', isToday && 'bg-sunken')}>
                <span className={cx('text-[11px]', isToday ? 'font-semibold text-ink' : 'text-muted')}>{WEEKDAYS_SHORT[i]}</span>
                <span
                  className={cx('flex h-7 w-7 items-center justify-center rounded-full text-[11px] tnum', d.count ? 'bg-accent text-white' : plan ? 'border border-dashed border-accent text-accent-ink' : 'text-faint')}
                  title={d.count ? `${d.distanceKm.toFixed(1)} km` : plan ? plan.title : 'Descanso'}
                >
                  {parseISODate(d.date).getDate()}
                </span>
                <span className="tnum h-3 text-[10px] text-muted">{d.count ? (d.distanceKm >= 0.1 ? d.distanceKm.toFixed(1) : '✓') : ''}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-6 border-t border-line/70 pt-5">
          <p className="mb-3 text-[13px] font-medium">Tiempo corriendo y caminando</p>
          <RunWalkBar {...breakdown} />
        </div>
      </Card>

      <NextCard rec={rec} nextPlanned={nextPlanned} coachDay={coachDay} />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <ChartFrame
          title="Evolución semanal"
          controls={<MetricSwitch value={weekMetric} onChange={setWeekMetric} />}
          table={<SimpleTable head={['Semana', 'Valor']} rows={weekly.map((w) => [w.label, metricLabel(metricValue(w, weekMetric, u), weekMetric, u)])} />}
        >
          <PeriodBars data={weekly} metric={weekMetric} units={u} />
        </ChartFrame>
        <ChartFrame
          title="Evolución mensual"
          controls={<MetricSwitch value={monthMetric} onChange={setMonthMetric} />}
          table={<SimpleTable head={['Mes', 'Valor']} rows={monthly.map((m) => [m.label, metricLabel(metricValue(m, monthMetric, u), monthMetric, u)])} />}
        >
          <PeriodBars data={monthly} metric={monthMetric} units={u} />
        </ChartFrame>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <ChartFrame
          className="lg:col-span-2"
          title="Ritmo medio · últimas carreras"
          table={<SimpleTable head={['Fecha', `Ritmo ${paceUnit(u)}`]} rows={pace.map((p) => [p.label, formatPace(p.pace, u)])} />}
        >
          <PaceLine data={pace} units={u} height={200} />
          <p className="mt-2 text-xs text-muted">Más arriba = más rápido.</p>
        </ChartFrame>
        <Card className="p-3 sm:p-4 lg:col-span-3">
          <div className="flex items-center justify-between px-2 pb-1 pt-1">
            <SectionTitle>Recientes</SectionTitle>
            <Link to="/actividad" className="mb-3 text-xs text-muted hover:text-ink">Ver todas</Link>
          </div>
          {recent.map((a) => <ActivityRow key={a.id} a={a} units={u} />)}
        </Card>
      </div>
    </>
  );
}

function Header({ name }: { name: string }) {
  return (
    <header className="mb-7 animate-fade-up sm:mb-9">
      <p className="eyebrow mb-2 first-letter:uppercase">{formatLongDate(today())}</p>
      <h1 className="display text-[38px] leading-[1.05] sm:text-5xl">
        {greeting()}{name ? `, ${name.split(' ')[0]}` : ''}.
      </h1>
    </header>
  );
}

function MetricSwitch({ value, onChange }: { value: PeriodMetric; onChange: (v: PeriodMetric) => void }) {
  return <Segmented size="sm" value={value} onChange={onChange} ariaLabel="Métrica" options={[{ value: 'distance', label: 'Dist.' }, { value: 'time', label: 'Tiempo' }, { value: 'count', label: 'Sesiones' }]} />;
}

function NextCard({ rec, nextPlanned, coachDay }: { rec: ReturnType<typeof recommend>; nextPlanned?: ReturnType<typeof useData>['planned'][number]; coachDay: string }) {
  const usePlan = nextPlanned && nextPlanned.date <= coachDay;
  return (
    <Card className="mt-6 overflow-hidden animate-fade-up">
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
        <div className="flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p className="eyebrow">Próximo entrenamiento recomendado</p>
            {!usePlan && <Badge tone={rec.status === 'tired' || rec.status === 'alert' ? 'warn' : 'accent'}>{STATUS_COPY[rec.status].label}</Badge>}
          </div>
          {usePlan ? (
            <>
              <h2 className="display text-3xl">{nextPlanned!.title}</h2>
              <p className="mt-1 text-sm text-muted">
                {relativeDay(nextPlanned!.date)} · {TYPE_LABEL[nextPlanned!.kind as keyof typeof TYPE_LABEL] ?? 'Estiramientos'}
                {nextPlanned!.targetDurationMin ? ` · ${nextPlanned!.targetDurationMin} min` : ''}
              </p>
              {nextPlanned!.description && <p className="mt-2 text-sm text-muted">{nextPlanned!.description}</p>}
            </>
          ) : (
            <>
              <h2 className="display text-3xl">{rec.title}</h2>
              <p className="mt-1 text-sm text-muted">
                {relativeDay(rec.date)}
                {rec.durationMin ? ` · ${rec.durationMin} min` : ''}
                {rec.steps[1] ? ` · ${rec.steps[1].detail}` : rec.steps[0] ? ` · ${rec.steps[0].detail}` : ''}
              </p>
            </>
          )}
        </div>
        <div className="flex gap-2">
          <Link to="/entrenador"><Button variant="secondary">Por qué <IconChevronRight size={16} /></Button></Link>
          {(usePlan ? nextPlanned!.date === today() && nextPlanned!.kind !== 'mobility' : rec.kind !== 'rest' && rec.kind !== 'mobility' && rec.date === today()) && (
            <Link to={usePlan ? `/entrenar?plan=${nextPlanned!.id}` : `/entrenar?tipo=${rec.kind}`}><Button icon={<IconPlay size={18} />}>Empezar</Button></Link>
          )}
        </div>
      </div>
    </Card>
  );
}
