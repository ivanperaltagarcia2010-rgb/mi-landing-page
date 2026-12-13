import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, IconButton, Input, Modal, PageHeader, Progress, SectionTitle, Select, cx } from '../components/ui';
import { IconAward, IconCheck, IconEdit, IconLock, IconPlus, IconTarget, IconTrash } from '../components/icons';
import { achievements, goalProgress, GOAL_KIND_LABEL, GOAL_TEMPLATES } from '../lib/goals';
import { formatNumber } from '../lib/format';
import { formatShortDate } from '../lib/dates';
import { nowISO, uid } from '../lib/activity';
import type { Goal, GoalKind } from '../lib/types';

export default function Goals() {
  const { goals, activities, saveGoal, deleteGoal } = useData();
  const toast = useToast();
  const [editing, setEditing] = useState<Goal | 'new' | null>(null);
  const [confirm, setConfirm] = useState<Goal | null>(null);
  const active = goals.filter((g) => !g.archived);
  const archived = goals.filter((g) => g.archived);
  const ach = useMemo(() => achievements(activities), [activities]);
  const unlocked = ach.filter((a) => a.unlocked).length;

  async function addTemplate(t: (typeof GOAL_TEMPLATES)[number]) {
    await saveGoal({ id: uid(), ...t, createdAt: nowISO(), updatedAt: nowISO() });
    toast('Objetivo añadido');
  }

  return (
    <>
      <PageHeader eyebrow="Objetivos" title="Lo que te mueve" subtitle="Metas personales y logros que celebran tu constancia. El progreso se calcula con tus actividades reales." actions={<Button icon={<IconPlus size={18} />} onClick={() => setEditing('new')}>Nuevo objetivo</Button>} />

      {active.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {active.map((g) => {
            const p = goalProgress(g, activities);
            return (
              <Card key={g.id} className="p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="eyebrow">{GOAL_KIND_LABEL[g.kind]}</p>
                    <h3 className="display mt-1.5 text-2xl">{g.title}</h3>
                  </div>
                  <div className="flex">
                    <IconButton label="Editar" onClick={() => setEditing(g)}><IconEdit size={17} /></IconButton>
                    <IconButton label="Eliminar" onClick={() => setConfirm(g)}><IconTrash size={17} /></IconButton>
                  </div>
                </div>
                {g.kind === 'custom' ? (
                  <Button className="mt-5" size="sm" variant={g.done ? 'secondary' : 'primary'} icon={<IconCheck size={15} />} onClick={() => saveGoal({ ...g, done: !g.done })}>{g.done ? 'Conseguido · deshacer' : 'Marcar como conseguido'}</Button>
                ) : (
                  <>
                    <p className="mt-5 flex items-baseline gap-1.5">
                      <span className="tnum text-3xl font-light">{formatNumber(p.current, p.unit === 'km' ? 1 : 0)}</span>
                      <span className="text-sm text-muted">/ {formatNumber(p.target, p.unit === 'km' ? 1 : 0)} {p.unit}</span>
                      {p.done && <Badge tone="sage" className="ml-2">Conseguido</Badge>}
                    </p>
                    <Progress value={p.pct} className="mt-3" />
                    <p className="mt-2 text-xs text-muted">{p.hint}</p>
                  </>
                )}
                {p.done && <button className="mt-3 text-xs text-muted hover:text-ink" onClick={() => saveGoal({ ...g, archived: true })}>Archivar</button>}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <EmptyState icon={<IconTarget size={24} />} title="Define tu primer objetivo" text="Elige uno de los propuestos o crea el tuyo." />
        </Card>
      )}

      <section className="mt-8">
        <SectionTitle>Sugerencias</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {GOAL_TEMPLATES.filter((t) => !goals.some((g) => g.title === t.title)).map((t) => (
            <button key={t.title} onClick={() => addTemplate(t)} className="rounded-full border border-line bg-surface px-4 py-2 text-sm text-muted transition-colors hover:border-faint hover:text-ink">
              + {t.title}
            </button>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <div className="flex items-baseline justify-between">
          <SectionTitle>Logros</SectionTitle>
          <span className="mb-3 text-xs text-muted">{unlocked} de {ach.length}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {ach.map((a) => (
            <div key={a.id} className={cx('card p-5 transition-all', !a.unlocked && 'bg-transparent shadow-none')}>
              <div className={cx('flex h-11 w-11 items-center justify-center rounded-full', a.unlocked ? 'bg-accent-soft text-accent-ink' : 'bg-sunken text-faint')}>
                {a.unlocked ? <IconAward size={20} /> : <IconLock size={18} />}
              </div>
              <p className={cx('mt-3 text-sm font-medium', !a.unlocked && 'text-muted')}>{a.title}</p>
              <p className="mt-0.5 text-xs text-muted">{a.description}</p>
              {a.unlocked && a.date && <p className="mt-2 text-[11px] text-accent-ink">{formatShortDate(a.date)}</p>}
              {!a.unlocked && a.progress != null && a.progress > 0 && <Progress value={a.progress * 100} className="mt-3" />}
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted">Tus récords personales están en <Link to="/evolucion" className="link">Mi evolución</Link>.</p>
      </section>

      {archived.length > 0 && (
        <section className="mt-10">
          <SectionTitle>Archivados</SectionTitle>
          <div className="space-y-2">
            {archived.map((g) => (
              <div key={g.id} className="flex items-center justify-between rounded-2xl bg-sunken/50 px-4 py-3 text-sm">
                <span>{g.title}</span>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => saveGoal({ ...g, archived: false })}>Recuperar</Button>
                  <IconButton label="Eliminar" onClick={() => setConfirm(g)}><IconTrash size={16} /></IconButton>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {editing && <GoalForm initial={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!confirm} onCancel={() => setConfirm(null)} onConfirm={async () => { await deleteGoal(confirm!.id); setConfirm(null); toast('Objetivo eliminado'); }} title="¿Eliminar objetivo?" text="Esta acción no se puede deshacer." />
    </>
  );
}

const TARGET_UNIT: Record<GoalKind, string> = {
  weekly_sessions: 'sesiones', weekly_distance: 'km', monthly_distance: 'km', continuous_distance: 'km', continuous_duration: 'min', consistency_weeks: 'semanas', custom: '',
};

function GoalForm({ initial, onClose }: { initial?: Goal; onClose: () => void }) {
  const { saveGoal } = useData();
  const toast = useToast();
  const [kind, setKind] = useState<GoalKind>(initial?.kind ?? 'weekly_sessions');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [target, setTarget] = useState(initial ? String(initial.target) : '3');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!title.trim()) er.title = 'Dale un nombre a tu objetivo.';
    const n = Number(target.replace(',', '.'));
    if (kind !== 'custom' && (!(n > 0) || n > 10000)) er.target = 'Introduce un valor positivo.';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      await saveGoal({ ...(initial ?? { id: uid(), createdAt: nowISO(), updatedAt: nowISO() }), kind, title: title.trim(), target: kind === 'custom' ? 1 : n });
      toast(initial ? 'Objetivo actualizado' : 'Objetivo creado');
      onClose();
    } catch {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={initial ? 'Editar objetivo' : 'Nuevo objetivo'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Tipo de objetivo" htmlFor="g-kind">
          <Select id="g-kind" value={kind} onChange={(e) => setKind(e.target.value as GoalKind)}>
            {(Object.keys(GOAL_KIND_LABEL) as GoalKind[]).map((k) => <option key={k} value={k}>{GOAL_KIND_LABEL[k]}</option>)}
          </Select>
        </Field>
        <Field label="Nombre" htmlFor="g-title" error={errors.title}><Input id="g-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Correr 5 km cómodamente" maxLength={80} invalid={!!errors.title} /></Field>
        {kind !== 'custom' && (
          <Field label="Meta" htmlFor="g-target" error={errors.target}><Input id="g-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} suffix={TARGET_UNIT[kind]} invalid={!!errors.target} /></Field>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={busy}>Guardar</Button>
        </div>
      </form>
    </Modal>
  );
}
