import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { Badge, Button, Card, PageHeader, SectionTitle, Segmented, cx } from '../components/ui';
import { IconAlert, IconCalendar, IconCheck, IconLeaf, IconPlay, IconSpark } from '../components/icons';
import { coachStatus, currentLevel, generateWeekPlan, LADDER, recommend, STATUS_COPY, type PlanDraft } from '../lib/coach';
import { addDays, relativeDay, startOfWeek, today, WEEKDAYS, weekdayIndex } from '../lib/dates';
import { weeklyStreak } from '../lib/stats';
import { nowISO, uid } from '../lib/activity';
import { TYPE_LABEL } from '../lib/format';

const PRINCIPLES = [
  ['Constancia antes que intensidad', 'Tres sesiones suaves cada semana construyen más que una sesión heroica de vez en cuando.'],
  ['La mayoría, a ritmo suave', 'Alrededor del 80 % de tu tiempo debería ser conversacional. Así se construye la base aeróbica.'],
  ['Descansar es entrenar', 'Las adaptaciones ocurren mientras te recuperas. Los días de descanso son parte del plan.'],
  ['Progresión prudente', 'Subir el volumen en torno a un 10 % por semana como máximo protege tendones y articulaciones.'],
  ['Sin dolor', 'Una molestia que cambia tu forma de moverte es una señal para parar, no para apretar los dientes.'],
  ['Tu propio camino', 'Los récords son una consecuencia. No hace falta superarlos en cada salida.'],
];

export default function Coach() {
  const { profile, activities, recovery, planned, savePlanned, deletePlanned } = useData();
  const toast = useToast();
  const navigate = useNavigate();
  const t = today();
  const [minutes, setMinutes] = useState<number | null>(null);
  const [planWeek, setPlanWeek] = useState<'this' | 'next'>('this');
  const [draft, setDraft] = useState<{ drafts: PlanDraft[]; notes: string[] } | null>(null);
  const [saving, setSaving] = useState(false);

  const status = useMemo(() => coachStatus({ profile, activities, recovery }), [profile, activities, recovery]);
  const rec = useMemo(() => recommend({ profile, activities, recovery, minutesOverride: minutes ?? undefined }), [profile, activities, recovery, minutes]);
  const level = useMemo(() => currentLevel(profile, activities), [profile, activities]);
  const streak = weeklyStreak(activities, 1);
  const hasCheckin = recovery.some((r) => r.date === t);
  const weekStart = planWeek === 'this' ? startOfWeek(t) : addDays(startOfWeek(t), 7);
  const plannedToday = planned.some((p) => p.date === t && p.status === 'planned' && p.title === rec.title);

  async function addToday() {
    await savePlanned({ id: uid(), date: t, kind: rec.kind, title: rec.title, description: rec.steps.map((s) => s.detail).join(' · '), targetDurationMin: rec.durationMin || undefined, status: 'planned', generated: true, createdAt: nowISO(), updatedAt: nowISO() });
    toast('Añadido al calendario');
  }

  function buildPlan() {
    setDraft(generateWeekPlan({ profile, activities, recovery, weekStart, existing: planned }));
  }

  async function applyPlan() {
    if (!draft) return;
    setSaving(true);
    try {
      const end = addDays(weekStart, 6);
      // replace earlier coach-generated sessions of that week that were not done yet
      for (const p of planned.filter((p) => p.generated && p.status === 'planned' && p.date >= weekStart && p.date <= end && p.date >= t)) await deletePlanned(p.id);
      for (const d of draft.drafts) {
        await savePlanned({ id: uid(), date: d.date, kind: d.kind, title: d.title, description: d.description, targetDurationMin: d.targetDurationMin, status: 'planned', generated: true, createdAt: nowISO(), updatedAt: nowISO() });
      }
      toast('Plan añadido a tu calendario');
      navigate('/calendario');
    } catch {
      setSaving(false);
    }
  }

  const tone = status.status === 'alert' ? 'danger' : status.status === 'tired' ? 'warn' : status.status === 'fresh' ? 'sage' : 'neutral';

  return (
    <>
      <PageHeader eyebrow="Mi entrenador" title="Tu plan, a tu medida" subtitle="Analizo tus últimas sesiones, tu recuperación y tu disponibilidad antes de recomendarte nada. Siempre te explico por qué." />

      {!hasCheckin && (
        <Card className="mb-6 flex flex-col gap-3 border-accent/30 bg-accent-soft/40 p-5 sm:flex-row sm:items-center">
          <IconLeaf size={22} className="text-accent-ink" />
          <p className="flex-1 text-sm">¿Cómo has dormido y cómo están tus piernas hoy? Con 30 segundos de registro la recomendación será mucho más precisa.</p>
          <Link to="/recuperacion"><Button size="sm">Registrar recuperación</Button></Link>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="p-6 sm:p-7 lg:col-span-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="eyebrow">Hoy · {WEEKDAYS[weekdayIndex(t)]}</p>
            <Badge tone={tone}>{STATUS_COPY[status.status].label}</Badge>
          </div>
          <h2 className="display mt-3 text-4xl">{rec.title}</h2>
          <p className="mt-1 text-sm text-muted">{rec.durationMin ? `${rec.durationMin} min · ` : ''}{rec.intensity === 'rest' ? 'Descanso' : rec.intensity === 'very_easy' ? 'Muy suave' : rec.intensity === 'easy_strides' ? 'Suave con progresivos' : 'Suave, ritmo conversacional'}</p>

          <ol className="mt-6 space-y-3">
            {rec.steps.map((s, i) => (
              <li key={i} className="flex gap-4">
                <span className="tnum mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sunken text-xs text-muted">{i + 1}</span>
                <div><p className="text-sm font-medium">{s.label}</p><p className="text-sm text-muted">{s.detail}</p></div>
              </li>
            ))}
          </ol>

          {(rec.kind !== 'rest' && rec.kind !== 'mobility') || minutes != null ? (
            <div className="mt-6 rounded-xl bg-sunken/60 p-4">
              <label htmlFor="c-min" className="flex items-center justify-between text-sm">
                <span>¿Cuánto tiempo tienes hoy?</span>
                <span className="tnum font-medium">{minutes ?? '—'} {minutes != null && 'min'}</span>
              </label>
              <input id="c-min" type="range" min={0} max={120} step={5} value={minutes ?? 30} onChange={(e) => setMinutes(Number(e.target.value))} className="mt-2 w-full" />
              {minutes != null && <button className="mt-1 text-xs text-muted hover:text-ink" onClick={() => setMinutes(null)}>Usar mi disponibilidad habitual</button>}
            </div>
          ) : (
            <button className="mt-6 text-sm text-muted hover:text-ink" onClick={() => setMinutes(30)}>Hoy sí tengo tiempo para entrenar</button>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            {rec.kind !== 'rest' && rec.kind !== 'mobility' && <Link to={`/entrenar?tipo=${rec.kind}`}><Button icon={<IconPlay size={18} />}>Empezar ahora</Button></Link>}
            {rec.kind !== 'rest' && <Button variant="secondary" icon={<IconCalendar size={17} />} onClick={addToday} disabled={plannedToday}>{plannedToday ? 'Ya en el calendario' : 'Añadir al calendario'}</Button>}
          </div>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6">
            <SectionTitle>Por qué esta recomendación</SectionTitle>
            <ul className="space-y-2.5">
              {rec.why.map((w, i) => <li key={i} className="flex gap-2.5 text-sm"><IconCheck size={16} className="mt-0.5 shrink-0 text-sage" />{w}</li>)}
            </ul>
            {rec.cautions.length > 0 && (
              <ul className="mt-4 space-y-2 border-t border-line/70 pt-4">
                {rec.cautions.map((w, i) => <li key={i} className="flex gap-2.5 text-sm text-muted"><IconAlert size={16} className="mt-0.5 shrink-0 text-warn" />{w}</li>)}
              </ul>
            )}
          </Card>
          <Card className="p-6">
            <SectionTitle>Tu estado</SectionTitle>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <Metric label="Recuperación hoy" value={status.readiness.score != null ? `${status.readiness.score}/100` : '—'} hint={status.readiness.label} />
              <Metric label="Últimos 7 días" value={`${status.load.sessions7} ses.`} hint={`${Math.round(status.load.minutes7)} min`} />
              <Metric label="Carga 7 d / media" value={status.load.ratio != null ? status.load.ratio.toFixed(2) : '—'} hint={status.load.ratio == null ? 'necesita 3–4 semanas de datos' : status.load.ratio > 1.3 ? 'subida rápida' : status.load.ratio < 0.8 ? 'por debajo de tu media' : 'equilibrada'} />
              <Metric label="Constancia" value={`${streak} sem.`} hint="seguidas entrenando" />
            </div>
          </Card>
        </div>
      </div>

      <Card className="mt-6 p-6 sm:p-7">
        <SectionTitle>Tu base aeróbica</SectionTitle>
        <p className="text-sm text-muted">{level.reason}</p>
        <div className="mt-5 flex gap-1" role="img" aria-label={`Nivel ${level.level} de ${LADDER.length - 1}`}>
          {LADDER.map((s) => (
            <div key={s.level} className="group relative flex-1">
              <div className={cx('h-2 rounded-full transition-colors', s.level <= level.level ? 'bg-accent' : 'bg-sunken', s.level === level.level && 'ring-2 ring-accent/30 ring-offset-2 ring-offset-surface')} />
              <span className="pointer-events-none absolute bottom-4 left-1/2 z-10 hidden w-44 -translate-x-1/2 rounded-lg border border-line bg-surface px-2 py-1 text-center text-[11px] shadow-soft group-hover:block">{s.label}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex justify-between text-xs text-muted">
          <span>Caminar</span><span>Carrera + caminata</span><span>Carrera continua</span>
        </div>
        <p className="mt-4 text-sm">Escalón actual: <strong className="font-medium">{LADDER[level.level].label}</strong>{level.level < LADDER.length - 1 && <> · siguiente: {LADDER[level.level + 1].label}</>}</p>
        <p className="mt-1 text-xs text-muted">Avanzas un escalón cuando dos sesiones seguidas se sienten cómodas (esfuerzo ≤ 6/10) y no hay fatiga. Retrocedes si una sesión resulta muy dura.</p>
      </Card>

      <Card className="mt-6 p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionTitle>Planificar la semana</SectionTitle>
          <Segmented size="sm" value={planWeek} onChange={(v) => { setPlanWeek(v); setDraft(null); }} options={[{ value: 'this', label: 'Esta semana' }, { value: 'next', label: 'Próxima' }]} />
        </div>
        <p className="text-sm text-muted">Genero sesiones según tu disponibilidad real ({profile.vacations.length ? 'periodo escolar o vacaciones según tus fechas' : 'periodo escolar'}), tu nivel y tu estado. Las sesiones que hayas creado tú no se tocan.</p>
        {!draft ? (
          <Button className="mt-4" variant="secondary" icon={<IconSpark size={17} />} onClick={buildPlan}>Proponer plan</Button>
        ) : (
          <div className="mt-5 animate-fade-in">
            <ul className="mb-4 space-y-1">{draft.notes.map((n, i) => <li key={i} className="text-xs text-muted">· {n}</li>)}</ul>
            {draft.drafts.length ? (
              <div className="divide-y divide-line/70 rounded-2xl border border-line">
                {draft.drafts.map((d) => (
                  <div key={d.date} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className="w-24 text-sm font-medium">{relativeDay(d.date)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{d.title} <span className="text-muted">· {d.targetDurationMin} min · {TYPE_LABEL[d.kind as keyof typeof TYPE_LABEL] ?? ''}</span></p>
                      <p className="text-xs text-muted">{d.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="mt-4 flex gap-2">
              <Button onClick={applyPlan} loading={saving} disabled={!draft.drafts.length}>Añadir al calendario</Button>
              <Button variant="ghost" onClick={() => setDraft(null)}>Descartar</Button>
            </div>
          </div>
        )}
      </Card>

      <section className="mt-6">
        <SectionTitle>Principios de tu entrenador</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PRINCIPLES.map(([t, d]) => (
            <div key={t} className="card p-5">
              <p className="font-medium">{t}</p>
              <p className="mt-1 text-sm text-muted">{d}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-faint">Las recomendaciones son orientativas y no sustituyen el consejo de un profesional sanitario o de un entrenador titulado.</p>
      </section>
    </>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="tnum mt-0.5 text-lg">{value}</p>
      {hint && <p className="text-[11px] text-faint">{hint}</p>}
    </div>
  );
}
