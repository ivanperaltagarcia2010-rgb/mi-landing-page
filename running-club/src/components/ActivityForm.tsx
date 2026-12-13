import { useMemo, useState, type FormEvent } from 'react';
import { Button, Field, Input, Segmented, Select, Textarea, Toggle, cx } from './ui';
import { useData } from '../state/data';
import { estimateCalories, nowISO, uid, defaultTitle } from '../lib/activity';
import { toHHMM, today } from '../lib/dates';
import { distanceUnit, formatDuration, formatPace, fromDisplayDistance, paceUnit, parseDuration, RPE_LABEL, toDisplayDistance, FEELING_LABEL, M_PER_FT } from '../lib/format';
import type { Activity, ActivityType, Feeling, Split } from '../lib/types';

interface Props {
  initial?: Activity;
  plannedSessionId?: string;
  defaultType?: ActivityType;
  onSaved: (a: Activity) => void;
  onCancel: () => void;
}

type Errors = Partial<Record<string, string>>;

const durStr = (s?: number) => (s ? formatDuration(s, { forceHours: s >= 3600 }) : '');

export function ActivityForm({ initial, plannedSessionId, defaultType, onSaved, onCancel }: Props) {
  const { profile, saveActivity } = useData();
  const u = profile.units;
  const [type, setType] = useState<ActivityType>(initial?.type ?? defaultType ?? profile.preferredType);
  const [date, setDate] = useState(initial?.date ?? today());
  const [time, setTime] = useState(initial?.startTime ?? toHHMM(new Date()));
  const [title, setTitle] = useState(initial?.title ?? '');
  const [distance, setDistance] = useState(initial ? String(+toDisplayDistance(initial.distanceM, u).toFixed(2)) : '');
  const [moving, setMoving] = useState(durStr(initial?.movingTimeS));
  const [elapsed, setElapsed] = useState(durStr(initial?.elapsedTimeS && initial.elapsedTimeS !== initial.movingTimeS ? initial.elapsedTimeS : undefined));
  const elevFactor = u === 'imperial' ? 1 / M_PER_FT : 1;
  const [gain, setGain] = useState(initial?.elevationGainM != null ? String(Math.round(initial.elevationGainM * elevFactor)) : '');
  const [loss, setLoss] = useState(initial?.elevationLossM != null ? String(Math.round(initial.elevationLossM * elevFactor)) : '');
  const [rpe, setRpe] = useState<number | undefined>(initial?.rpe);
  const [feeling, setFeeling] = useState<Feeling | ''>(initial?.feeling ?? '');
  const [pain, setPain] = useState(Boolean(initial?.pain));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const hasTrack = Boolean(initial?.track?.length);
  const [splitsText, setSplitsText] = useState(!hasTrack && initial?.splits?.length ? initial.splits.map((s) => formatDuration(s.timeS)).join(' ') : '');
  const [runMin, setRunMin] = useState(initial?.segments ? String(Math.round(initial.segments.filter((s) => s.kind === 'run').reduce((a, s) => a + s.durationS, 0) / 60)) : '');
  const [walkMin, setWalkMin] = useState(initial?.segments ? String(Math.round(initial.segments.filter((s) => s.kind === 'walk').reduce((a, s) => a + s.durationS, 0) / 60)) : '');
  const [kcalMode, setKcalMode] = useState<'none' | 'auto' | 'manual'>(initial?.caloriesKcal != null ? 'manual' : profile.estimateCalories && profile.weightKg ? 'auto' : 'none');
  const [kcal, setKcal] = useState(initial?.caloriesKcal != null ? String(initial.caloriesKcal) : '');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const distM = useMemo(() => {
    const v = Number(distance.replace(',', '.'));
    return Number.isFinite(v) && v > 0 ? fromDisplayDistance(v, u) : 0;
  }, [distance, u]);
  const movingS = parseDuration(moving);
  const livePace = distM > 0 && movingS ? movingS / (distM / 1000) : null;
  const autoKcal = estimateCalories(type, distM, profile.weightKg);

  function validate(): Errors {
    const e: Errors = {};
    if (!date) e.date = 'Indica la fecha.';
    else if (date > today()) e.date = 'La fecha no puede ser futura.';
    if (!/^\d{2}:\d{2}$/.test(time)) e.time = 'Hora no válida.';
    const dv = Number(distance.replace(',', '.'));
    if (distance.trim() === '' || !Number.isFinite(dv) || dv < 0) e.distance = 'Introduce una distancia válida (0 si no la conoces).';
    else if (dv > 300) e.distance = 'La distancia parece demasiado grande.';
    if (movingS == null || movingS <= 0) e.moving = 'Usa el formato mm:ss o h:mm:ss (p. ej. 32:15).';
    else if (movingS > 24 * 3600) e.moving = 'Duración no válida.';
    const el = elapsed.trim() ? parseDuration(elapsed) : null;
    if (elapsed.trim() && (el == null || el <= 0)) e.elapsed = 'Formato mm:ss o h:mm:ss.';
    else if (el != null && movingS != null && el < movingS) e.elapsed = 'No puede ser menor que el tiempo en movimiento.';
    if (livePace != null && livePace < 150) e.distance = 'Ese ritmo (menos de 2:30/km) no es realista: revisa distancia y tiempo.';
    for (const [k, v] of [['gain', gain], ['loss', loss]] as const) {
      if (v.trim() && (!Number.isFinite(Number(v)) || Number(v) < 0)) e[k] = 'Número positivo.';
    }
    if (splitsText.trim()) {
      const parts = splitsText.trim().split(/[\s,;]+/);
      if (parts.some((p) => parseDuration(p) == null)) e.splits = 'Escribe cada parcial como m:ss separado por espacios.';
    }
    if (type === 'run_walk' && (runMin || walkMin)) {
      const r = Number(runMin || 0), w = Number(walkMin || 0);
      if (!Number.isFinite(r) || !Number.isFinite(w) || r < 0 || w < 0) e.segments = 'Minutos no válidos.';
      else if (movingS && (r + w) * 60 > movingS * 1.05 + 60) e.segments = 'La suma supera el tiempo en movimiento.';
    }
    if (kcalMode === 'manual' && kcal.trim() && (!Number.isFinite(Number(kcal)) || Number(kcal) < 0 || Number(kcal) > 5000)) e.kcal = 'Valor no válido.';
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const el = elapsed.trim() ? parseDuration(elapsed)! : movingS!;
    let splits: Split[] | undefined = initial?.splits;
    if (!hasTrack) {
      splits = splitsText.trim()
        ? splitsText.trim().split(/[\s,;]+/).map((p, i) => {
            const t = parseDuration(p)!;
            return { index: i + 1, distanceM: 1000, timeS: t, paceSPerKm: t };
          })
        : undefined;
    }
    const segments =
      type === 'run_walk' && (Number(runMin) > 0 || Number(walkMin) > 0)
        ? [
            ...(Number(runMin) > 0 ? [{ kind: 'run' as const, durationS: Number(runMin) * 60 }] : []),
            ...(Number(walkMin) > 0 ? [{ kind: 'walk' as const, durationS: Number(walkMin) * 60 }] : []),
          ]
        : type === 'run_walk' ? initial?.segments : undefined;
    const calories = kcalMode === 'auto' ? autoKcal : kcalMode === 'manual' && kcal.trim() ? Math.round(Number(kcal)) : undefined;
    const a: Activity = {
      ...(initial ?? { id: uid(), source: 'manual' as const, createdAt: nowISO(), updatedAt: nowISO() }),
      type,
      date,
      startTime: time,
      title: title.trim() || defaultTitle(type, time),
      distanceM: hasTrack && initial && Math.abs(toDisplayDistance(initial.distanceM, u) - Number(distance)) < 0.006 ? initial.distanceM : distM,
      movingTimeS: movingS!,
      elapsedTimeS: el,
      elevationGainM: gain.trim() ? Number(gain) / elevFactor : undefined,
      elevationLossM: loss.trim() ? Number(loss) / elevFactor : undefined,
      caloriesKcal: calories,
      caloriesEstimated: calories != null ? true : undefined,
      rpe,
      feeling: feeling || undefined,
      pain,
      notes: notes.trim() || undefined,
      splits,
      segments,
      plannedSessionId: initial?.plannedSessionId ?? plannedSessionId,
    };
    try {
      await saveActivity(a);
      onSaved(a);
    } catch {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Segmented<ActivityType>
        ariaLabel="Tipo de actividad"
        value={type}
        onChange={setType}
        className="w-full"
        options={[{ value: 'run', label: 'Carrera' }, { value: 'walk', label: 'Caminata' }, { value: 'run_walk', label: 'Combinada' }]}
      />
      <div className="grid grid-cols-2 gap-4">
        <Field label="Fecha" htmlFor="f-date" error={errors.date}>
          <Input id="f-date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} invalid={!!errors.date} />
        </Field>
        <Field label="Hora de inicio" htmlFor="f-time" error={errors.time}>
          <Input id="f-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} invalid={!!errors.time} />
        </Field>
      </div>
      <Field label="Título" htmlFor="f-title" optional>
        <Input id="f-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={defaultTitle(type, time)} maxLength={80} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Distancia" htmlFor="f-dist" error={errors.distance}>
          <Input id="f-dist" inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value)} placeholder="5,00" suffix={distanceUnit(u)} invalid={!!errors.distance} />
        </Field>
        <Field label="Tiempo en movimiento" htmlFor="f-mov" error={errors.moving} hint="mm:ss o h:mm:ss">
          <Input id="f-mov" inputMode="numeric" value={moving} onChange={(e) => setMoving(e.target.value)} placeholder="32:15" invalid={!!errors.moving} />
        </Field>
        <Field label="Tiempo transcurrido" htmlFor="f-el" error={errors.elapsed} hint="Incluye paradas" optional>
          <Input id="f-el" inputMode="numeric" value={elapsed} onChange={(e) => setElapsed(e.target.value)} placeholder={moving || '35:00'} invalid={!!errors.elapsed} />
        </Field>
        <div className="flex flex-col justify-center rounded-xl bg-sunken/70 px-4 py-2">
          <p className="eyebrow">Ritmo medio</p>
          <p className="tnum text-xl font-light">{formatPace(livePace, u)} <span className="text-xs text-muted">{paceUnit(u)}</span></p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Desnivel positivo" htmlFor="f-gain" error={errors.gain} optional>
          <Input id="f-gain" inputMode="numeric" value={gain} onChange={(e) => setGain(e.target.value)} suffix={u === 'imperial' ? 'ft' : 'm'} invalid={!!errors.gain} />
        </Field>
        <Field label="Desnivel negativo" htmlFor="f-loss" error={errors.loss} optional>
          <Input id="f-loss" inputMode="numeric" value={loss} onChange={(e) => setLoss(e.target.value)} suffix={u === 'imperial' ? 'ft' : 'm'} invalid={!!errors.loss} />
        </Field>
      </div>

      {type === 'run_walk' && (
        <div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Minutos corriendo" htmlFor="f-run" optional>
              <Input id="f-run" inputMode="numeric" value={runMin} onChange={(e) => setRunMin(e.target.value)} suffix="min" />
            </Field>
            <Field label="Minutos caminando" htmlFor="f-walk" optional>
              <Input id="f-walk" inputMode="numeric" value={walkMin} onChange={(e) => setWalkMin(e.target.value)} suffix="min" />
            </Field>
          </div>
          {errors.segments && <p className="mt-1 text-xs text-danger">{errors.segments}</p>}
        </div>
      )}

      {!hasTrack && (
        <Field label="Ritmo por kilómetro" htmlFor="f-splits" error={errors.splits} optional hint="Tiempo de cada km completo, separado por espacios: 6:10 6:02 5:58">
          <Input id="f-splits" value={splitsText} onChange={(e) => setSplitsText(e.target.value)} placeholder="6:10 6:02 5:58" invalid={!!errors.splits} />
        </Field>
      )}

      <Field label={`Esfuerzo percibido${rpe ? ` · ${rpe}/10 · ${RPE_LABEL[rpe]}` : ''}`} optional hint="1 = muy suave · 10 = máximo. Tu entrenador lo usa para adaptar la carga.">
        <div className="flex gap-1">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRpe(rpe === n ? undefined : n)}
              aria-pressed={rpe === n}
              aria-label={`Esfuerzo ${n}: ${RPE_LABEL[n]}`}
              className={cx('tnum h-9 flex-1 rounded-lg text-[13px] transition-all', rpe === n ? 'bg-ink text-canvas' : rpe && n < rpe ? 'bg-accent-soft text-accent-ink' : 'bg-sunken text-muted hover:text-ink')}
            >
              {n}
            </button>
          ))}
        </div>
      </Field>

      <Field label="Sensaciones" optional>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(FEELING_LABEL) as Feeling[]).map((f) => (
            <button key={f} type="button" onClick={() => setFeeling(feeling === f ? '' : f)} aria-pressed={feeling === f} className={cx('rounded-full border px-3.5 py-1.5 text-[13px] transition-all', feeling === f ? 'border-ink bg-ink text-canvas' : 'border-line text-muted hover:text-ink')}>
              {FEELING_LABEL[f]}
            </button>
          ))}
        </div>
      </Field>

      <Toggle checked={pain} onChange={setPain} label="He notado dolor o molestias" description="Tu entrenador no recomendará correr mientras haya dolor reciente." />

      <Field label="Notas personales" htmlFor="f-notes" optional>
        <Textarea id="f-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="Ruta, clima, cómo te has sentido…" />
      </Field>

      <Field label="Calorías (estimación)" error={errors.kcal} optional hint={kcalMode === 'auto' ? (autoKcal != null ? `≈ ${autoKcal} kcal, estimado con tu peso y la distancia. Es una aproximación.` : 'Añade tu peso en el perfil para poder estimarlas.') : kcalMode === 'manual' ? 'Por ejemplo, el valor que te dio tu reloj. Se guarda marcado como estimación.' : 'No se guardarán calorías.'}>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={kcalMode} onChange={(e) => setKcalMode(e.target.value as any)} className="w-auto">
            <option value="none">No registrar</option>
            <option value="auto" disabled={!profile.weightKg}>Estimar automáticamente</option>
            <option value="manual">Introducir manualmente</option>
          </Select>
          {kcalMode === 'manual' && <Input inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value)} className="w-32" suffix="kcal" invalid={!!errors.kcal} />}
        </div>
      </Field>

      {Object.keys(errors).length > 0 && <p className="text-sm text-danger" role="alert">Revisa los campos marcados.</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" loading={saving}>{initial ? 'Guardar cambios' : 'Guardar actividad'}</Button>
      </div>
    </form>
  );
}
