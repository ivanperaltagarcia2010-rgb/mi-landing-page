import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { activeMs, currentPace, elapsedMs, getTracker, liveDistance, type GpsState, type LiveState } from '../lib/live';
import { activityFromTrack, defaultTitle, estimateCalories, nowISO, uid } from '../lib/activity';
import { toHHMM, toISODate } from '../lib/dates';
import { distanceUnit, formatDistance, formatDuration, formatPace, fromDisplayDistance, paceUnit, RPE_LABEL, FEELING_LABEL, TYPE_LABEL } from '../lib/format';
import { Badge, Button, Card, ConfirmDialog, Field, Input, PageHeader, Segmented, Textarea, Toggle, cx } from '../components/ui';
import { RouteMap } from '../components/RouteMap';
import { SplitsTable } from '../components/SplitsTable';
import { IconInfo, IconLocate, IconPause, IconPlay, IconStop, IconRun, IconWalk } from '../components/icons';
import { recommend } from '../lib/coach';
import type { Activity, ActivityType, Feeling } from '../lib/types';

function useTracker(): LiveState {
  const t = getTracker();
  return useSyncExternalStore(t.subscribe, () => t.snapshot);
}

function useNow(active: boolean, ms = 500) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [active, ms]);
  return now;
}

const GPS_COPY: Record<GpsState, { label: string; tone: 'neutral' | 'sage' | 'warn' | 'danger' }> = {
  off: { label: 'GPS inactivo', tone: 'neutral' },
  requesting: { label: 'Solicitando permiso…', tone: 'neutral' },
  searching: { label: 'Buscando señal…', tone: 'warn' },
  weak: { label: 'Señal GPS débil', tone: 'warn' },
  ok: { label: 'GPS preciso', tone: 'sage' },
  denied: { label: 'Permiso de ubicación denegado', tone: 'danger' },
  unavailable: { label: 'GPS no disponible', tone: 'danger' },
  error: { label: 'Error de GPS', tone: 'danger' },
};

export default function Train() {
  const s = useTracker();
  const tracker = getTracker();
  const [recoveredAck, setRecoveredAck] = useState(() => !tracker.recovered);

  if (!recoveredAck && (s.status === 'running' || s.status === 'paused')) {
    return (
      <>
        <PageHeader eyebrow="Entrenar" title="Sesión recuperada" subtitle="Había un entrenamiento en curso cuando se cerró la página. El cronómetro ha seguido contando con la hora real." />
        <Card className="flex flex-wrap gap-2 p-6">
          <Button onClick={() => { tracker.resumeRecovered(); setRecoveredAck(true); }} icon={<IconPlay size={18} />}>Continuar entrenamiento</Button>
          <Button variant="secondary" onClick={() => { tracker.finish(); setRecoveredAck(true); }}>Finalizar ahora</Button>
        </Card>
      </>
    );
  }
  if (s.status === 'idle') return <Setup s={s} />;
  if (s.status === 'finished') return <Summary s={s} />;
  return <Live s={s} />;
}

// ── Setup ──────────────────────────────────────────────────────

function Setup({ s }: { s: LiveState }) {
  const tracker = getTracker();
  const { profile, activities, recovery, planned } = useData();
  const [params] = useSearchParams();
  const planId = params.get('plan') ?? undefined;
  const plan = planned.find((p) => p.id === planId);
  const rec = useMemo(() => recommend({ profile, activities, recovery }), [profile, activities, recovery]);
  const [showInfo, setShowInfo] = useState(false);

  useEffect(() => {
    const t = params.get('tipo') as ActivityType | null;
    const type: ActivityType = plan && plan.kind !== 'rest' && plan.kind !== 'mobility' ? plan.kind : t && ['run', 'walk', 'run_walk'].includes(t) ? t : profile.preferredType;
    tracker.configure({ type, plannedSessionId: plan?.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId]);

  // Warm up the GPS while on this screen so the first fix is ready when starting.
  useEffect(() => {
    if (s.useGps) tracker.probeGps();
    return () => tracker.stopProbe();
  }, [s.useGps, tracker]);

  const gps = GPS_COPY[s.gps];
  const guide = plan ? { title: plan.title, text: plan.description ?? (plan.targetDurationMin ? `${plan.targetDurationMin} min` : '') } : rec.kind !== 'rest' ? { title: rec.title, text: rec.steps.map((x) => x.detail).join(' · ') } : null;

  return (
    <>
      <PageHeader eyebrow="Entrenar" title="Nueva sesión" subtitle="Elige el tipo de sesión y pulsa empezar. Mantén la pantalla encendida durante el entrenamiento." />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="space-y-6 p-6 lg:col-span-3">
          <div>
            <p className="mb-2 text-[13px] font-medium">Tipo de sesión</p>
            <Segmented<ActivityType> value={s.type} onChange={(type) => tracker.configure({ type })} className="w-full" options={[{ value: 'run', label: 'Carrera' }, { value: 'walk', label: 'Caminata' }, { value: 'run_walk', label: 'Combinada' }]} />
          </div>
          <Toggle
            checked={s.useGps}
            onChange={(useGps) => { tracker.configure({ useGps }); if (!useGps) tracker.stopProbe(); }}
            label="Usar GPS del dispositivo"
            description="Calcula distancia, ritmo y recorrido. Sin GPS solo se mide el tiempo y podrás introducir la distancia al terminar."
          />
          {s.useGps && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-sunken/60 px-4 py-3 text-sm">
              <IconLocate size={18} className="text-muted" />
              <Badge tone={gps.tone}>{gps.label}</Badge>
              {s.lastAccuracy != null && <span className="tnum text-xs text-muted">± {Math.round(s.lastAccuracy)} m</span>}
              {s.gps === 'denied' && (
                <div className="w-full space-y-1 text-xs text-muted">
                  <p>El navegador tiene bloqueada la ubicación para esta web. Para verte en el mapa:</p>
                  <p><span className="text-ink">iPhone:</span> Ajustes › Privacidad › Localización › Safari: «Al usar la app» y «Ubicación exacta». Luego, en Safari, «aA» › Ajustes del sitio web › Ubicación › Permitir.</p>
                  <p><span className="text-ink">Android (Chrome):</span> toca el candado junto a la dirección › Permisos › Ubicación › Permitir, y activa la ubicación del móvil.</p>
                  <p>Después recarga la página. También puedes entrenar sin GPS.</p>
                </div>
              )}
              {s.gps === 'unavailable' && <p className="w-full text-xs text-muted">{window.isSecureContext ? 'Este dispositivo o navegador no ofrece geolocalización.' : 'La geolocalización requiere HTTPS.'} Puedes entrenar sin GPS.</p>}
              {s.gps === 'searching' && <p className="w-full text-xs text-muted">Sal al exterior, lejos de edificios altos, y espera unos segundos a que la señal sea precisa.</p>}
              {s.here && s.here.acc > 100 && <p className="w-full text-xs text-muted">Tu posición es muy aproximada (± {Math.round(s.here.acc)} m). En iPhone, revisa que esté activada la <span className="text-ink">Ubicación exacta</span> para Safari (Ajustes › Privacidad › Localización › Safari).</p>}
            </div>
          )}
          {s.useGps && s.here && <RouteMap track={[]} here={s.here} className="h-60 border border-line" />}
          {s.useGps && !s.here && (s.gps === 'requesting' || s.gps === 'searching') && (
            <div className="flex h-24 items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-sm text-muted">
              <IconLocate size={16} /> Buscando tu posición…
            </div>
          )}
          <Button size="lg" className="h-14 w-full text-base" icon={<IconPlay size={22} />} onClick={() => tracker.start()}>
            Empezar {TYPE_LABEL[s.type].toLowerCase()}
          </Button>
          <button type="button" onClick={() => setShowInfo((v) => !v)} className="flex items-center gap-2 text-sm text-muted hover:text-ink" aria-expanded={showInfo}>
            <IconInfo size={16} /> Cómo funciona el GPS en el navegador
          </button>
          {showInfo && (
            <div className="space-y-2 rounded-xl border border-line p-4 text-sm text-muted animate-fade-in">
              <p><strong className="font-medium text-ink">Pantalla encendida.</strong> Los navegadores móviles suspenden el GPS de las páginas en segundo plano o con la pantalla bloqueada. Running Club pide al sistema mantener la pantalla activa (Wake Lock) mientras entrenas.</p>
              <p><strong className="font-medium text-ink">Si bloqueas el móvil</strong>, el cronómetro sigue siendo correcto (usa la hora real), pero los tramos sin señal se unirán en línea recta, lo que puede subestimar la distancia.</p>
              <p><strong className="font-medium text-ink">Instálala</strong> en la pantalla de inicio («Añadir a pantalla de inicio») para una experiencia a pantalla completa.</p>
              <p><strong className="font-medium text-ink">Precisión.</strong> Se descartan lecturas con error superior a 35 m y saltos imposibles. El ritmo actual se calcula con los últimos 30 segundos.</p>
              <p><strong className="font-medium text-ink">Privacidad.</strong> Tu ubicación solo se usa durante la sesión y se guarda junto a tu actividad, nunca se comparte.</p>
            </div>
          )}
        </Card>
        <Card className="p-6 lg:col-span-2">
          <p className="eyebrow mb-2">{plan ? 'Sesión del calendario' : 'Sugerencia de tu entrenador'}</p>
          {guide ? (
            <>
              <h2 className="display text-2xl">{guide.title}</h2>
              <p className="mt-2 text-sm text-muted">{guide.text}</p>
            </>
          ) : (
            <>
              <h2 className="display text-2xl">{rec.title}</h2>
              <p className="mt-2 text-sm text-muted">Tu entrenador recomienda descansar hoy. Si sales igualmente, que sea un paseo suave.</p>
            </>
          )}
          <p className="mt-4 text-xs text-muted">Ritmo conversacional: deberías poder hablar en frases completas.</p>
        </Card>
      </div>
    </>
  );
}

// ── Live ───────────────────────────────────────────────────────

function Live({ s }: { s: LiveState }) {
  const tracker = getTracker();
  const { profile } = useData();
  const u = profile.units;
  const now = useNow(s.status === 'running');
  const active = activeMs(s, now) / 1000;
  const elapsed = elapsedMs(s, now) / 1000;
  const dist = liveDistance(s);
  const cur = currentPace(s, now);
  const avg = dist > 50 ? active / (dist / 1000) : null;
  const [confirm, setConfirm] = useState(false);
  const [showMap, setShowMap] = useState(true);
  const gps = GPS_COPY[s.gps];
  const segNow = s.type === 'run_walk' ? (activeMs(s, now) - s.modeSinceActiveMs) / 1000 : 0;

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={cx('h-2.5 w-2.5 rounded-full', s.status === 'running' ? 'bg-accent animate-pulse2' : 'bg-faint')} />
          <span className="text-sm font-medium">{s.status === 'running' ? 'En curso' : 'En pausa'} · {TYPE_LABEL[s.type]}</span>
        </div>
        <div className="flex items-center gap-2">
          {s.useGps && <Badge tone={gps.tone}>{gps.label}</Badge>}
          {s.wakeLock === 'unsupported' && <Badge tone="warn">Mantén la pantalla encendida</Badge>}
        </div>
      </div>

      <Card className="p-6 text-center sm:p-8">
        <p className="eyebrow">Tiempo en movimiento</p>
        <p className={cx('tnum mt-2 text-[68px] font-extralight leading-none tracking-tight sm:text-[84px]', s.status === 'paused' && 'text-muted')} aria-live="off">
          {formatDuration(active, { forceHours: active >= 3600 })}
        </p>
        <div className="mt-8 grid grid-cols-2 gap-y-7 border-t border-line/70 pt-7">
          <LiveStat label="Distancia" value={s.useGps ? formatDistance(dist, u) : '—'} unit={s.useGps ? distanceUnit(u) : ''} />
          <LiveStat label="Ritmo actual" value={s.useGps ? formatPace(cur, u) : '—'} unit={s.useGps ? paceUnit(u) : ''} />
          <LiveStat label="Ritmo medio" value={s.useGps ? formatPace(avg, u) : '—'} unit={s.useGps ? paceUnit(u) : ''} />
          <LiveStat label="Tiempo total" value={formatDuration(elapsed)} />
        </div>
        {!s.useGps && <p className="mt-5 text-xs text-muted">Sesión sin GPS: introducirás la distancia al finalizar.</p>}
      </Card>

      {s.type === 'run_walk' && (
        <Card className="mt-4 p-4">
          <div className="flex items-center justify-between gap-3">
            <Segmented
              value={s.mode}
              onChange={(m) => tracker.switchMode(m)}
              ariaLabel="Tramo actual"
              options={[{ value: 'run', label: <span className="flex items-center gap-1.5"><IconRun size={16} /> Corriendo</span> }, { value: 'walk', label: <span className="flex items-center gap-1.5"><IconWalk size={16} /> Caminando</span> }]}
            />
            <span className="tnum text-sm text-muted">tramo {formatDuration(segNow)}</span>
          </div>
        </Card>
      )}

      {s.useGps && (
        <div className="mt-4">
          <button type="button" className="mb-2 text-xs text-muted hover:text-ink" onClick={() => setShowMap((v) => !v)}>{showMap ? 'Ocultar mapa' : 'Mostrar mapa'}</button>
          {showMap && (s.points.length || s.here ? <RouteMap track={s.points} here={s.here} live className="h-64 border border-line" /> : <div className="flex h-24 items-center justify-center rounded-2xl border border-dashed border-line text-sm text-muted">El recorrido aparecerá cuando haya señal GPS precisa.</div>)}
        </div>
      )}

      <div className="sticky bottom-24 z-20 mt-6 flex gap-3 lg:bottom-6">
        {s.status === 'running' ? (
          <Button size="lg" variant="secondary" className="h-16 flex-1 text-base" icon={<IconPause size={22} />} onClick={() => tracker.pause()}>Pausar</Button>
        ) : (
          <Button size="lg" variant="accent" className="h-16 flex-1 text-base" icon={<IconPlay size={22} />} onClick={() => tracker.resume()}>Reanudar</Button>
        )}
        <Button size="lg" className="h-16 flex-1 text-base" icon={<IconStop size={20} />} onClick={() => setConfirm(true)}>Finalizar</Button>
      </div>

      <ConfirmDialog open={confirm} onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); tracker.finish(); }} title="¿Finalizar entrenamiento?" text="Se generará el resumen de la sesión. Podrás revisarlo antes de guardarlo." confirmLabel="Finalizar" />
    </div>
  );
}

function LiveStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div>
      <p className="eyebrow">{label}</p>
      <p className="mt-1">
        <span className="tnum text-[32px] font-light">{value}</span>
        {unit && <span className="ml-1 text-xs text-muted">{unit}</span>}
      </p>
    </div>
  );
}

// ── Summary ────────────────────────────────────────────────────

function Summary({ s }: { s: LiveState }) {
  const tracker = getTracker();
  const navigate = useNavigate();
  const toast = useToast();
  const { profile, saveActivity, planned, savePlanned } = useData();
  const u = profile.units;
  const hasTrack = s.points.length >= 2;

  const base: Activity = useMemo(() => {
    const movingTimeS = Math.round(s.accMs / 1000);
    const elapsedTimeS = Math.round(((s.endedAt ?? Date.now()) - (s.startedAt ?? Date.now())) / 1000);
    if (hasTrack) {
      const a = activityFromTrack({ track: s.points, type: s.type, source: 'live', profile, movingTimeS, elapsedTimeS });
      const start = new Date(s.startedAt!);
      return { ...a, date: toISODate(start), startTime: toHHMM(start) };
    }
    const start = new Date(s.startedAt ?? Date.now());
    return {
      id: uid(), type: s.type, date: toISODate(start), startTime: toHHMM(start), distanceM: 0, movingTimeS, elapsedTimeS,
      source: 'live', createdAt: nowISO(), updatedAt: nowISO(),
    };
  }, [s, hasTrack, profile]);

  const [type, setType] = useState<ActivityType>(s.type);
  const [title, setTitle] = useState('');
  const [manualDist, setManualDist] = useState('');
  const [rpe, setRpe] = useState<number>();
  const [feeling, setFeeling] = useState<Feeling>();
  const [pain, setPain] = useState(false);
  const [notes, setNotes] = useState('');
  const [discard, setDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const distM = hasTrack ? base.distanceM : (() => { const v = Number(manualDist.replace(',', '.')); return Number.isFinite(v) && v > 0 ? fromDisplayDistance(v, u) : 0; })();
  const avg = distM > 50 ? base.movingTimeS / (distM / 1000) : null;

  async function save() {
    if (!hasTrack && manualDist.trim() && !(Number(manualDist.replace(',', '.')) >= 0)) return setErr('Distancia no válida.');
    if (base.movingTimeS < 10) return setErr('La sesión es demasiado corta para guardarla.');
    setSaving(true);
    const kcal = profile.estimateCalories ? estimateCalories(type, distM, profile.weightKg) : undefined;
    const a: Activity = {
      ...base,
      type,
      distanceM: distM,
      title: title.trim() || defaultTitle(type, base.startTime),
      rpe,
      feeling,
      pain,
      notes: notes.trim() || undefined,
      segments: type === 'run_walk' && s.segments.length ? s.segments : undefined,
      caloriesKcal: kcal,
      caloriesEstimated: kcal != null ? true : undefined,
      plannedSessionId: s.plannedSessionId,
    };
    try {
      await saveActivity(a);
      const plan = planned.find((p) => p.id === s.plannedSessionId) ?? planned.find((p) => p.date === a.date && p.status === 'planned' && p.kind === a.type);
      if (plan) await savePlanned({ ...plan, status: 'completed', activityId: a.id });
      tracker.reset();
      toast('Entrenamiento guardado');
      navigate(`/actividad/${a.id}`, { replace: true });
    } catch {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader eyebrow="Resumen" title="¡Sesión completada!" subtitle="Revisa los datos, añade cómo te has sentido y guárdala en tu historial." />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card className="p-6">
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
              <SumStat label="Distancia" value={distM ? formatDistance(distM, u) : '—'} unit={distanceUnit(u)} />
              <SumStat label="Tiempo en mov." value={formatDuration(base.movingTimeS)} />
              <SumStat label="Ritmo medio" value={formatPace(avg, u)} unit={paceUnit(u)} />
              <SumStat label="Tiempo total" value={formatDuration(base.elapsedTimeS)} />
              {base.elevationGainM != null && <SumStat label="Desnivel +" value={`${base.elevationGainM}`} unit="m" />}
              {base.elevationLossM != null && <SumStat label="Desnivel −" value={`${base.elevationLossM}`} unit="m" />}
              {s.segments.length > 0 && type === 'run_walk' && (
                <>
                  <SumStat label="Corriendo" value={formatDuration(s.segments.filter((x) => x.kind === 'run').reduce((a, x) => a + x.durationS, 0))} />
                  <SumStat label="Caminando" value={formatDuration(s.segments.filter((x) => x.kind === 'walk').reduce((a, x) => a + x.durationS, 0))} />
                </>
              )}
            </div>
            {!hasTrack && (
              <div className="mt-6 border-t border-line/70 pt-5">
                <Field label="Distancia recorrida" htmlFor="s-dist" optional hint={s.useGps ? 'No se obtuvo señal GPS suficiente. Si conoces la distancia, introdúcela.' : 'Sesión sin GPS. Introduce la distancia si la conoces.'}>
                  <Input id="s-dist" inputMode="decimal" value={manualDist} onChange={(e) => setManualDist(e.target.value)} suffix={distanceUnit(u)} className="max-w-[180px]" />
                </Field>
              </div>
            )}
          </Card>
          {hasTrack && <RouteMap track={base.track!} className="h-72 border border-line" />}
          {base.splits && base.splits.length > 0 && (
            <Card className="p-6">
              <h3 className="mb-3 text-[15px] font-medium">Ritmo por kilómetro</h3>
              <SplitsTable splits={base.splits} units={u} />
            </Card>
          )}
        </div>
        <Card className="space-y-5 p-6 lg:col-span-2">
          <Segmented<ActivityType> value={type} onChange={setType} className="w-full" options={[{ value: 'run', label: 'Carrera' }, { value: 'walk', label: 'Caminata' }, { value: 'run_walk', label: 'Combinada' }]} />
          <Field label="Título" htmlFor="s-title" optional>
            <Input id="s-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={defaultTitle(type, base.startTime)} />
          </Field>
          <Field label={`Esfuerzo percibido${rpe ? ` · ${RPE_LABEL[rpe]}` : ''}`} optional>
            <div className="flex gap-1">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" onClick={() => setRpe(n)} aria-pressed={rpe === n} className={cx('tnum h-9 flex-1 rounded-lg text-[13px]', rpe === n ? 'bg-ink text-canvas' : 'bg-sunken text-muted')}>{n}</button>
              ))}
            </div>
          </Field>
          <Field label="Sensaciones" optional>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(FEELING_LABEL) as Feeling[]).map((f) => (
                <button key={f} type="button" onClick={() => setFeeling(f)} aria-pressed={feeling === f} className={cx('rounded-full border px-3 py-1.5 text-[13px]', feeling === f ? 'border-ink bg-ink text-canvas' : 'border-line text-muted')}>{FEELING_LABEL[f]}</button>
              ))}
            </div>
          </Field>
          <Toggle checked={pain} onChange={setPain} label="He notado dolor o molestias" />
          <Field label="Notas" htmlFor="s-notes" optional>
            <Textarea id="s-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          {err && <p className="text-sm text-danger" role="alert">{err}</p>}
          <div className="flex flex-col gap-2">
            <Button size="lg" onClick={save} loading={saving}>Guardar actividad</Button>
            <Button variant="ghost" onClick={() => setDiscard(true)}>Descartar</Button>
          </div>
        </Card>
      </div>
      <ConfirmDialog open={discard} onCancel={() => setDiscard(false)} onConfirm={() => { tracker.reset(); navigate('/'); }} title="¿Descartar sesión?" text="Se perderán los datos de este entrenamiento." confirmLabel="Descartar" />
    </>
  );
}

function SumStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div>
      <p className="eyebrow">{label}</p>
      <p className="mt-1"><span className="tnum text-2xl font-light">{value}</span>{unit && <span className="ml-1 text-xs text-muted">{unit}</span>}</p>
    </div>
  );
}

