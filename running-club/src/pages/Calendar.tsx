import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { Badge, Button, ConfirmDialog, Field, IconButton, Input, Modal, PageHeader, Segmented, Select, Textarea, cx } from '../components/ui';
import { IconCheck, IconChevronLeft, IconChevronRight, IconEdit, IconPlay, IconPlus, IconTrash, IconX } from '../components/icons';
import { addDays, addMonths, formatLongDate, formatMonth, parseISODate, startOfMonth, startOfWeek, today, WEEKDAYS, WEEKDAYS_SHORT, formatShortDate } from '../lib/dates';
import { availabilityFor } from '../lib/coach';
import { nowISO, uid } from '../lib/activity';
import { formatDistance, distanceUnit, TYPE_LABEL } from '../lib/format';
import type { PlannedKind, PlannedSession } from '../lib/types';

const KIND_LABEL: Record<PlannedKind, string> = { ...TYPE_LABEL, rest: 'Descanso', mobility: 'Estiramientos' };

export default function CalendarPage() {
  const { planned, activities, profile, savePlanned } = useData();
  const toast = useToast();
  const t = today();
  const [view, setView] = useState<'week' | 'month'>(() => (window.innerWidth < 768 ? 'week' : 'month'));
  const [cursor, setCursor] = useState(t);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<PlannedSession | 'new' | null>(null);
  const [newDate, setNewDate] = useState(t);
  const [dragId, setDragId] = useState<string | null>(null);

  const byDate = useMemo(() => {
    const m = new Map<string, PlannedSession[]>();
    for (const p of planned) m.set(p.date, [...(m.get(p.date) ?? []), p]);
    return m;
  }, [planned]);
  const actsByDate = useMemo(() => {
    const m = new Map<string, typeof activities>();
    for (const a of activities) m.set(a.date, [...(m.get(a.date) ?? []), a]);
    return m;
  }, [activities]);

  const days = useMemo(() => {
    if (view === 'week') return Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(cursor), i));
    const first = startOfWeek(startOfMonth(cursor));
    const last = addDays(addMonths(startOfMonth(cursor), 1), -1);
    const out: string[] = [];
    for (let d = first; d <= last || out.length % 7 !== 0; d = addDays(d, 1)) out.push(d);
    return out;
  }, [view, cursor]);

  const move = (dir: number) => setCursor((c) => (view === 'week' ? addDays(c, 7 * dir) : addMonths(c, dir)));
  const title = view === 'week' ? `${formatShortDate(days[0])} – ${formatShortDate(days[6])}` : formatMonth(cursor);

  async function drop(date: string) {
    const p = planned.find((x) => x.id === dragId);
    setDragId(null);
    if (!p || p.date === date) return;
    await savePlanned({ ...p, date });
    toast(`Sesión movida al ${formatShortDate(date)}`);
  }

  const openNew = (date: string) => { setNewDate(date); setEditing('new'); };

  return (
    <>
      <PageHeader
        eyebrow="Calendario"
        title="Tu planificación"
        subtitle="Organiza tus sesiones según tu disponibilidad real. Arrastra una sesión para cambiarla de día."
        actions={<Button icon={<IconPlus size={18} />} onClick={() => openNew(selected ?? t)}>Nueva sesión</Button>}
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-1">
            <IconButton label="Anterior" onClick={() => move(-1)}><IconChevronLeft /></IconButton>
            <IconButton label="Siguiente" onClick={() => move(1)}><IconChevronRight /></IconButton>
            <h2 className="display ml-2 text-2xl capitalize">{title}</h2>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setCursor(t)}>Hoy</Button>
            <Segmented size="sm" value={view} onChange={setView} options={[{ value: 'week', label: 'Semana' }, { value: 'month', label: 'Mes' }]} />
          </div>
        </div>

        {view === 'month' ? (
          <div>
            <div className="grid grid-cols-7 border-b border-line/70 text-center text-[11px] text-muted">
              {WEEKDAYS_SHORT.map((d) => <div key={d} className="py-2">{d}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {days.map((d) => {
                const inMonth = d.slice(0, 7) === cursor.slice(0, 7);
                const av = availabilityFor(profile, d);
                const ps = byDate.get(d) ?? [];
                const as = actsByDate.get(d) ?? [];
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelected(d)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => drop(d)}
                    className={cx(
                      'relative flex min-h-[76px] flex-col items-stretch gap-1 border-b border-r border-line/50 p-1.5 text-left transition-colors hover:bg-sunken/50 sm:min-h-[108px] sm:p-2',
                      !inMonth && 'opacity-40',
                      av.mode === 'vacation' && 'bg-sand/15',
                    )}
                    aria-label={`${formatLongDate(d)}: ${ps.length} sesiones planificadas, ${as.length} actividades`}
                  >
                    <span className={cx('tnum flex h-6 w-6 items-center justify-center rounded-full text-xs', d === t ? 'bg-ink text-canvas' : 'text-muted')}>{parseISODate(d).getDate()}</span>
                    {ps.slice(0, 2).map((p) => (
                      <span
                        key={p.id}
                        draggable
                        onDragStart={(e) => { e.stopPropagation(); setDragId(p.id); }}
                        className={cx('truncate rounded-md px-1.5 py-0.5 text-[10.5px] sm:text-[11px]', chipClass(p))}
                      >
                        {p.status === 'completed' && '✓ '}{p.title}
                      </span>
                    ))}
                    {ps.length > 2 && <span className="text-[10px] text-muted">+{ps.length - 2}</span>}
                    {as.length > 0 && !ps.some((p) => p.status === 'completed') && <span className="mt-auto flex gap-0.5">{as.map((a) => <span key={a.id} className="h-1.5 w-1.5 rounded-full bg-accent" />)}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-line/60 md:grid md:grid-cols-7 md:divide-x md:divide-y-0">
            {days.map((d, i) => {
              const av = availabilityFor(profile, d);
              const ps = byDate.get(d) ?? [];
              const as = actsByDate.get(d) ?? [];
              const rest = !ps.some((p) => p.kind !== 'rest') && !as.length;
              return (
                <div
                  key={d}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => drop(d)}
                  className={cx('flex min-h-[64px] gap-3 p-3 md:min-h-[300px] md:flex-col', av.mode === 'vacation' && 'bg-sand/15', dragId && 'transition-colors hover:bg-accent-soft/40')}
                >
                  <button type="button" onClick={() => setSelected(d)} className="w-16 shrink-0 text-left md:w-auto">
                    <p className={cx('text-xs', d === t ? 'font-semibold text-accent-ink' : 'text-muted')}>{WEEKDAYS[i].slice(0, 3)}</p>
                    <p className={cx('tnum text-2xl font-light', d === t && 'text-accent-ink')}>{parseISODate(d).getDate()}</p>
                    <p className="text-[10.5px] text-faint">{av.available ? `${av.minutes} min` : av.stretch ? 'estirar' : 'descanso'}</p>
                  </button>
                  <div className="flex flex-1 flex-col gap-1.5">
                    {ps.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        draggable
                        onDragStart={() => setDragId(p.id)}
                        onDragEnd={() => setDragId(null)}
                        onClick={() => setSelected(d)}
                        className={cx('rounded-xl px-2.5 py-2 text-left text-xs transition-shadow hover:shadow-soft', chipClass(p))}
                      >
                        <p className="font-medium">{p.status === 'completed' && '✓ '}{p.title}</p>
                        {p.targetDurationMin && <p className="opacity-75">{p.targetDurationMin} min</p>}
                      </button>
                    ))}
                    {as.filter((a) => !ps.some((p) => p.activityId === a.id)).map((a) => (
                      <Link key={a.id} to={`/actividad/${a.id}`} className="rounded-xl border border-accent/30 px-2.5 py-2 text-xs hover:bg-accent-soft/40">
                        <p className="font-medium">● {a.title}</p>
                        <p className="text-muted">{formatDistance(a.distanceM, profile.units, 1)} {distanceUnit(profile.units)}</p>
                      </Link>
                    ))}
                    {rest && <p className="py-2 text-xs text-faint md:text-center">Descanso</p>}
                    <button type="button" onClick={() => openNew(d)} className="mt-auto hidden rounded-lg py-1 text-xs text-faint hover:bg-sunken hover:text-ink md:block" aria-label={`Añadir sesión el ${formatLongDate(d)}`}>+ Añadir</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-accent-soft" /> Planificada</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-sage/20" /> Completada</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" /> Actividad registrada</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-sand/40" /> Vacaciones</span>
        <span>Los días sin sesiones son días de descanso.</span>
      </div>

      {selected && <DayPanel date={selected} onClose={() => setSelected(null)} onEdit={(p) => setEditing(p)} onNew={() => openNew(selected)} />}
      {editing && <PlannedForm initial={editing === 'new' ? undefined : editing} date={newDate} onClose={() => setEditing(null)} />}
    </>
  );
}

function chipClass(p: PlannedSession) {
  if (p.status === 'completed') return 'bg-sage/20 text-sage';
  if (p.status === 'skipped') return 'bg-sunken text-faint line-through';
  if (p.kind === 'rest') return 'bg-sunken text-muted';
  return 'bg-accent-soft text-accent-ink';
}

function DayPanel({ date, onClose, onEdit, onNew }: { date: string; onClose: () => void; onEdit: (p: PlannedSession) => void; onNew: () => void }) {
  const { planned, activities, profile, savePlanned, deletePlanned } = useData();
  const toast = useToast();
  const [confirm, setConfirm] = useState<PlannedSession | null>(null);
  const ps = planned.filter((p) => p.date === date);
  const as = activities.filter((a) => a.date === date);
  const av = availabilityFor(profile, date);
  const t = today();

  async function complete(p: PlannedSession) {
    const match = as.find((a) => a.type === p.kind && !planned.some((x) => x.activityId === a.id)) ?? as.find((a) => !planned.some((x) => x.activityId === a.id));
    await savePlanned({ ...p, status: 'completed', activityId: match?.id });
    toast(match ? 'Completada y vinculada a tu actividad' : 'Marcada como completada');
  }

  return (
    <Modal open onClose={onClose} title={formatLongDate(date).replace(/^\w/, (c) => c.toUpperCase())} footer={<Button icon={<IconPlus size={17} />} onClick={onNew}>Añadir sesión</Button>}>
      <p className="mb-4 text-sm text-muted">
        {av.mode === 'vacation' ? 'Vacaciones' : 'Periodo escolar'} · {av.available ? `${av.minutes} min disponibles` : av.stretch ? 'descanso con estiramientos' : 'día de descanso'}
      </p>
      {!ps.length && !as.length && (
        <div className="rounded-2xl bg-sunken/60 p-4 text-sm">
          <p className="font-medium">Día de descanso</p>
          <p className="mt-1 text-muted">Descansar también es entrenar: es cuando tu cuerpo asimila el trabajo y se hace más fuerte.</p>
        </div>
      )}
      <div className="space-y-3">
        {ps.map((p) => (
          <div key={p.id} className="rounded-2xl border border-line p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{p.title}</p>
                <p className="text-xs text-muted">{KIND_LABEL[p.kind]}{p.targetDurationMin ? ` · ${p.targetDurationMin} min` : ''}{p.targetDistanceKm ? ` · ${p.targetDistanceKm} km` : ''}{p.generated ? ' · propuesta del entrenador' : ''}</p>
              </div>
              <Badge tone={p.status === 'completed' ? 'sage' : p.status === 'skipped' ? 'neutral' : 'accent'}>{p.status === 'completed' ? 'Completada' : p.status === 'skipped' ? 'Omitida' : 'Planificada'}</Badge>
            </div>
            {p.description && <p className="mt-2 text-sm text-muted">{p.description}</p>}
            {p.activityId && <Link to={`/actividad/${p.activityId}`} className="link mt-2 inline-block text-sm">Ver actividad vinculada</Link>}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {p.status === 'planned' && p.date === t && p.kind !== 'rest' && p.kind !== 'mobility' && (
                <Link to={`/entrenar?plan=${p.id}`}><Button size="sm" icon={<IconPlay size={15} />}>Empezar</Button></Link>
              )}
              {p.status !== 'completed' && <Button size="sm" variant="secondary" icon={<IconCheck size={15} />} onClick={() => complete(p)}>Completada</Button>}
              {p.status === 'planned' && <Button size="sm" variant="ghost" icon={<IconX size={15} />} onClick={() => savePlanned({ ...p, status: 'skipped' })}>Omitir</Button>}
              {p.status !== 'planned' && <Button size="sm" variant="ghost" onClick={() => savePlanned({ ...p, status: 'planned', activityId: undefined })}>Volver a planificada</Button>}
              <Button size="sm" variant="ghost" icon={<IconEdit size={15} />} onClick={() => onEdit(p)}>Editar</Button>
              <Button size="sm" variant="ghost" icon={<IconTrash size={15} />} onClick={() => setConfirm(p)}>Eliminar</Button>
            </div>
          </div>
        ))}
        {as.map((a) => (
          <Link key={a.id} to={`/actividad/${a.id}`} className="block rounded-2xl bg-sunken/60 p-4 hover:bg-sunken">
            <p className="text-xs text-muted">Actividad registrada</p>
            <p className="font-medium">{a.title}</p>
            <p className="tnum text-xs text-muted">{formatDistance(a.distanceM, profile.units)} {distanceUnit(profile.units)} · {Math.round(a.movingTimeS / 60)} min</p>
          </Link>
        ))}
      </div>
      <ConfirmDialog open={!!confirm} onCancel={() => setConfirm(null)} onConfirm={async () => { await deletePlanned(confirm!.id); setConfirm(null); toast('Sesión eliminada'); }} title="¿Eliminar sesión?" text="Se quitará del calendario." />
    </Modal>
  );
}

function PlannedForm({ initial, date, onClose }: { initial?: PlannedSession; date: string; onClose: () => void }) {
  const { savePlanned } = useData();
  const toast = useToast();
  const [d, setD] = useState(initial?.date ?? date);
  const [kind, setKind] = useState<PlannedKind>(initial?.kind ?? 'run');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [dur, setDur] = useState(initial?.targetDurationMin ? String(initial.targetDurationMin) : '');
  const [dist, setDist] = useState(initial?.targetDistanceKm ? String(initial.targetDistanceKm) : '');
  const [desc, setDesc] = useState(initial?.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!d) er.date = 'Elige una fecha.';
    if (dur && (!(Number(dur) > 0) || Number(dur) > 600)) er.dur = 'Minutos entre 1 y 600.';
    if (dist && (!(Number(dist.replace(',', '.')) > 0) || Number(dist.replace(',', '.')) > 200)) er.dist = 'Distancia no válida.';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      await savePlanned({
        ...(initial ?? { id: uid(), status: 'planned' as const, createdAt: nowISO(), updatedAt: nowISO() }),
        date: d,
        kind,
        title: title.trim() || KIND_LABEL[kind],
        targetDurationMin: dur ? Number(dur) : undefined,
        targetDistanceKm: dist ? Number(dist.replace(',', '.')) : undefined,
        description: desc.trim() || undefined,
        generated: initial?.generated && initial.date === d && initial.kind === kind ? initial.generated : false,
      });
      toast(initial ? 'Sesión actualizada' : 'Sesión creada');
      onClose();
    } catch {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={initial ? 'Editar sesión' : 'Nueva sesión'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Fecha" htmlFor="p-date" error={errors.date}><Input id="p-date" type="date" value={d} onChange={(e) => setD(e.target.value)} /></Field>
          <Field label="Tipo" htmlFor="p-kind">
            <Select id="p-kind" value={kind} onChange={(e) => setKind(e.target.value as PlannedKind)}>
              {(Object.keys(KIND_LABEL) as PlannedKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Título" htmlFor="p-title" optional><Input id="p-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={KIND_LABEL[kind]} maxLength={60} /></Field>
        {kind !== 'rest' && (
          <div className="grid grid-cols-2 gap-4">
            <Field label="Duración objetivo" htmlFor="p-dur" error={errors.dur} optional><Input id="p-dur" inputMode="numeric" value={dur} onChange={(e) => setDur(e.target.value)} suffix="min" /></Field>
            <Field label="Distancia objetivo" htmlFor="p-dist" error={errors.dist} optional><Input id="p-dist" inputMode="decimal" value={dist} onChange={(e) => setDist(e.target.value)} suffix="km" /></Field>
          </div>
        )}
        <Field label="Descripción" htmlFor="p-desc" optional><Textarea id="p-desc" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Ej.: 5′ calentamiento · 20′ suave · 5′ vuelta a la calma" /></Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={busy}>Guardar</Button>
        </div>
      </form>
    </Modal>
  );
}
