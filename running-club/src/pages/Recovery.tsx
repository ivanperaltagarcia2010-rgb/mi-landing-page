import { useMemo, useState, type FormEvent } from 'react';
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { Badge, Button, Card, ConfirmDialog, Field, Input, PageHeader, ScaleInput, SectionTitle, Textarea, Toggle, IconButton } from '../components/ui';
import { ChartFrame, ChartTooltipBox, SimpleTable, useChartColors } from '../components/charts';
import { IconEdit, IconLeaf, IconTrash } from '../components/icons';
import { readinessScore, coachStatus, STATUS_COPY } from '../lib/coach';
import { formatShortDate, relativeDay, today } from '../lib/dates';
import { nowISO, uid } from '../lib/activity';
import type { RecoveryLog } from '../lib/types';

export default function Recovery() {
  const { recovery, profile, activities, deleteRecovery } = useData();
  const toast = useToast();
  const t = today();
  const todays = recovery.find((r) => r.date === t);
  const [editing, setEditing] = useState<RecoveryLog | null | 'new'>(todays ? null : 'new');
  const [confirm, setConfirm] = useState<RecoveryLog | null>(null);
  const sorted = useMemo(() => [...recovery].sort((a, b) => b.date.localeCompare(a.date)), [recovery]);
  const status = coachStatus({ profile, activities, recovery });
  const chart = useMemo(() => [...sorted].slice(0, 30).reverse().map((r) => ({ label: formatShortDate(r.date), score: readinessScore(r), sleep: r.sleepHours })), [sorted]);
  const c = useChartColors();

  return (
    <>
      <PageHeader eyebrow="Recuperación" title="Descansar también es entrenar" subtitle="El progreso no ocurre mientras corres, sino mientras te recuperas. Registra cómo estás y tu entrenador adaptará las sesiones." />

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          {editing ? (
            <CheckinForm initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />
          ) : (
            <Card className="p-6 sm:p-7">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">Hoy</p>
                  <p className="display mt-2 text-5xl">{todays ? readinessScore(todays) : '—'}<span className="text-xl text-muted">/100</span></p>
                  <p className="mt-1 text-sm text-muted">Índice de recuperación</p>
                </div>
                {todays && <Button variant="secondary" size="sm" icon={<IconEdit size={15} />} onClick={() => setEditing(todays)}>Editar</Button>}
              </div>
              {todays && (
                <div className="mt-6 grid grid-cols-3 gap-4 border-t border-line/70 pt-5 text-sm sm:grid-cols-6">
                  <Mini label="Sueño" value={`${todays.sleepHours} h`} />
                  <Mini label="Descanso" value={`${todays.sleepQuality}/5`} />
                  <Mini label="Fatiga" value={`${todays.fatigue}/5`} />
                  <Mini label="Piernas" value={`${todays.legHeaviness}/5`} />
                  <Mini label="Molestias" value={`${todays.soreness}/5`} />
                  <Mini label="Energía" value={`${todays.energy}/5`} />
                </div>
              )}
              {todays?.pain && <p className="mt-4 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">Has registrado dolor. Hoy no se recomienda correr. Si persiste, consulta con un profesional sanitario.</p>}
            </Card>
          )}
        </div>
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6">
            <SectionTitle>Cómo lo usa tu entrenador</SectionTitle>
            <div className="mb-3"><Badge tone={status.status === 'alert' ? 'danger' : status.status === 'tired' ? 'warn' : status.status === 'fresh' ? 'sage' : 'neutral'}>{STATUS_COPY[status.status].label}</Badge></div>
            <p className="text-sm text-muted">{STATUS_COPY[status.status].text}</p>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              <li>· Con dolor registrado no se recomienda correr.</li>
              <li>· Con poco sueño, fatiga alta o piernas pesadas, la sesión se convierte en paseo o descanso.</li>
              <li>· Nunca se sube la intensidad si hay señales de fatiga.</li>
            </ul>
          </Card>
          <Card className="p-6">
            <SectionTitle>Claves de una buena recuperación</SectionTitle>
            <ul className="space-y-2 text-sm text-muted">
              <li><strong className="font-medium text-ink">Sueño:</strong> entre 7 y 9 horas, con horarios regulares.</li>
              <li><strong className="font-medium text-ink">Hidratación y comida:</strong> come suficiente, especialmente tras sesiones largas.</li>
              <li><strong className="font-medium text-ink">Movilidad suave:</strong> caderas, tobillos y espalda los días de descanso.</li>
              <li><strong className="font-medium text-ink">Escucha:</strong> pesadez que dura varios días indica que necesitas aflojar.</li>
            </ul>
          </Card>
        </div>
      </div>

      {chart.length >= 2 && (
        <ChartFrame className="mt-6" title="Índice de recuperación" table={<SimpleTable head={['Fecha', 'Índice', 'Sueño']} rows={chart.map((r) => [r.label, r.score, `${r.sleep} h`])} />}>
          <div style={{ height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={c.grid} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis domain={[0, 100]} tickLine={false} axisLine={false} width={40} />
                <Tooltip content={({ active, payload }) => (active && payload?.length ? <ChartTooltipBox title={payload[0].payload.label} rows={[{ label: 'Índice', value: payload[0].payload.score }, { label: 'Sueño', value: `${payload[0].payload.sleep} h` }]} /> : null)} />
                <Line type="monotone" dataKey="score" stroke={c.accent} strokeWidth={2} dot={{ r: 4, fill: c.accent, stroke: c.surface, strokeWidth: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>
      )}

      <Card className="mt-6 p-3 sm:p-4">
        <div className="flex items-center justify-between px-2 pt-1">
          <SectionTitle>Historial</SectionTitle>
          <Button size="sm" variant="ghost" className="mb-3" onClick={() => setEditing('new')}>Registrar otro día</Button>
        </div>
        {!sorted.length && <p className="flex items-center gap-2 px-3 py-6 text-sm text-muted"><IconLeaf size={18} /> Aún no hay registros.</p>}
        {sorted.slice(0, 30).map((r) => (
          <div key={r.id} className="flex items-center gap-4 rounded-2xl px-3 py-3 hover:bg-sunken/50">
            <span className="tnum flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sunken text-sm">{readinessScore(r)}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{relativeDay(r.date)} {r.pain && <Badge tone="danger" className="ml-1">dolor</Badge>}</p>
              <p className="truncate text-xs text-muted">{r.sleepHours} h de sueño · fatiga {r.fatigue}/5 · piernas {r.legHeaviness}/5 · energía {r.energy}/5{r.sorenessArea ? ` · ${r.sorenessArea}` : ''}</p>
            </div>
            <IconButton label="Editar" onClick={() => { setEditing(r); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><IconEdit size={17} /></IconButton>
            <IconButton label="Eliminar" onClick={() => setConfirm(r)}><IconTrash size={17} /></IconButton>
          </div>
        ))}
      </Card>
      <ConfirmDialog open={!!confirm} onCancel={() => setConfirm(null)} onConfirm={async () => { await deleteRecovery(confirm!.id); setConfirm(null); toast('Registro eliminado'); }} title="¿Eliminar registro?" text="Se eliminará este registro de recuperación." />
    </>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs text-muted">{label}</p><p className="tnum mt-0.5">{value}</p></div>;
}

function CheckinForm({ initial, onDone }: { initial?: RecoveryLog; onDone: () => void }) {
  const { recovery, saveRecovery } = useData();
  const toast = useToast();
  const [date, setDate] = useState(initial?.date ?? today());
  const [sleepHours, setSleep] = useState(initial?.sleepHours ?? 7.5);
  const [sleepQuality, setSQ] = useState<number | undefined>(initial?.sleepQuality);
  const [fatigue, setFatigue] = useState<number | undefined>(initial?.fatigue);
  const [legHeaviness, setLegs] = useState<number | undefined>(initial?.legHeaviness);
  const [soreness, setSoreness] = useState<number | undefined>(initial?.soreness);
  const [sorenessArea, setArea] = useState(initial?.sorenessArea ?? '');
  const [energy, setEnergy] = useState<number | undefined>(initial?.energy);
  const [pain, setPain] = useState(initial?.pain ?? false);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!date || date > today()) return setError('Elige una fecha válida (no futura).');
    if ([sleepQuality, fatigue, legHeaviness, soreness, energy].some((v) => v == null)) return setError('Responde a todas las escalas.');
    const existing = recovery.find((r) => r.date === date && r.id !== initial?.id);
    setBusy(true);
    try {
      await saveRecovery({
        id: initial?.id ?? existing?.id ?? uid(),
        date, sleepHours, sleepQuality: sleepQuality!, fatigue: fatigue!, legHeaviness: legHeaviness!, soreness: soreness!, energy: energy!, pain,
        sorenessArea: sorenessArea.trim() || undefined, notes: notes.trim() || undefined,
        createdAt: initial?.createdAt ?? existing?.createdAt ?? nowISO(), updatedAt: nowISO(),
      });
      toast('Recuperación registrada');
      onDone();
    } catch {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6 sm:p-7">
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="display text-3xl">¿Cómo estás hoy?</h2>
          <Input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} className="h-9 w-auto py-1 text-sm" aria-label="Fecha" />
        </div>
        <Field label={`Horas de sueño · ${sleepHours} h`} htmlFor="r-sleep">
          <input id="r-sleep" type="range" min={3} max={12} step={0.5} value={sleepHours} onChange={(e) => setSleep(Number(e.target.value))} className="w-full" />
        </Field>
        <Field label="Sensación de descanso"><ScaleInput name="Sensación de descanso" value={sleepQuality} onChange={setSQ} low="Muy mala" high="Excelente" /></Field>
        <Field label="Fatiga general"><ScaleInput name="Fatiga general" value={fatigue} onChange={setFatigue} low="Ninguna" high="Extrema" /></Field>
        <Field label="Pesadez de piernas"><ScaleInput name="Pesadez de piernas" value={legHeaviness} onChange={setLegs} low="Ligeras" high="Muy pesadas" /></Field>
        <Field label="Molestias musculares"><ScaleInput name="Molestias musculares" value={soreness} onChange={setSoreness} low="Ninguna" high="Fuertes" /></Field>
        {soreness != null && soreness >= 3 && (
          <Field label="¿Dónde?" htmlFor="r-area" optional><Input id="r-area" value={sorenessArea} onChange={(e) => setArea(e.target.value)} placeholder="Gemelos, rodilla derecha…" maxLength={80} /></Field>
        )}
        <Field label="Sensación de energía"><ScaleInput name="Sensación de energía" value={energy} onChange={setEnergy} low="Muy baja" high="Muy alta" /></Field>
        <Toggle checked={pain} onChange={setPain} label="Tengo dolor (no solo cansancio)" description="Dolor agudo, localizado o que cambia tu forma de moverte." />
        <Field label="Notas" htmlFor="r-notes" optional><Textarea id="r-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-[64px]" /></Field>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          {initial && <Button type="button" variant="secondary" onClick={onDone}>Cancelar</Button>}
          <Button type="submit" loading={busy}>Guardar</Button>
        </div>
      </form>
    </Card>
  );
}
