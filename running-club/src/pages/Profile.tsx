import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useData } from '../state/data';
import { useAuth } from '../state/auth';
import { useToast } from '../state/toast';
import { Badge, Button, Card, ConfirmDialog, Field, IconButton, Input, PageHeader, Segmented, Select, Toggle } from '../components/ui';
import { AvailabilityEditor } from '../components/AvailabilityEditor';
import { IconDownload, IconTrash, IconUpload } from '../components/icons';
import { backupToJSON, downloadFile, parseBackup } from '../lib/exporters';
import { formatShortDate, today } from '../lib/dates';
import { uid } from '../lib/activity';
import { RUN_DAYS_LABEL, weekPatternFor } from '../lib/defaults';
import type { ActivityType, Experience, Profile as P, ThemeMode, UnitSystem } from '../lib/types';

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="grid gap-6 p-6 sm:p-7 md:grid-cols-3">
      <div>
        <h2 className="text-[15px] font-medium">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      <div className="space-y-5 md:col-span-2">{children}</div>
    </Card>
  );
}

export default function ProfilePage() {
  const data = useData();
  const { profile, updateProfile } = data;
  const auth = useAuth();
  const toast = useToast();
  const [draft, setDraft] = useState({ name: profile.name, age: profile.age?.toString() ?? '', height: profile.heightCm?.toString() ?? '', weight: profile.weightKg?.toString() ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [vac, setVac] = useState({ start: '', end: '', label: '' });
  const [vacError, setVacError] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [availTab, setAvailTab] = useState<'school' | 'vacation'>('school');

  const save = async (patch: Partial<P>, msg = 'Preferencias guardadas') => {
    try { await updateProfile(patch); toast(msg); } catch { /* handled */ }
  };

  // Datos personales: se guardan solos mientras escribes (y al salir del campo).
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const timer = useRef<number>();
  const pendingPatch = useRef<Partial<P> | null>(null);

  function validate(d: typeof draft): Partial<P> | null {
    const e: Record<string, string> = {};
    if (!d.name.trim()) e.name = 'El nombre es obligatorio.';
    const num = (v: string, min: number, max: number, k: string) => {
      if (!v.trim()) return undefined;
      const n = Number(v.replace(',', '.'));
      if (!Number.isFinite(n) || n < min || n > max) { e[k] = `Valor entre ${min} y ${max}.`; return undefined; }
      return n;
    };
    const age = num(d.age, 5, 110, 'age');
    const heightCm = num(d.height, 100, 240, 'height');
    const weightKg = num(d.weight, 25, 250, 'weight');
    setErrors(e);
    if (Object.keys(e).length) return null;
    return { name: d.name.trim(), age, heightCm, weightKg };
  }

  async function flushPersonal() {
    window.clearTimeout(timer.current);
    const patch = pendingPatch.current;
    if (!patch) return;
    pendingPatch.current = null;
    setSaveState('saving');
    try { await updateProfile(patch); setSaveState('saved'); } catch { setSaveState('error'); }
  }

  function editPersonal(next: typeof draft) {
    setDraft(next);
    const patch = validate(next);
    window.clearTimeout(timer.current);
    if (!patch) { pendingPatch.current = null; setSaveState('idle'); return; }
    pendingPatch.current = patch;
    setSaveState('saving');
    timer.current = window.setTimeout(flushPersonal, 600);
  }

  // si se cambia de página o se cierra la app con un cambio sin guardar, se guarda igualmente
  const flushRef = useRef(flushPersonal);
  flushRef.current = flushPersonal;
  useEffect(() => {
    const onHide = () => { flushRef.current(); };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
      flushRef.current();
    };
  }, []);

  // al cambiar de nivel, la semana se ajusta a lo recomendado para ese nivel
  async function applyPattern(e: Experience) {
    await save({ schoolAvailability: weekPatternFor(e, 'school'), vacationAvailability: weekPatternFor(e, 'vacation') }, 'Semana ajustada a tu nivel');
  }
  async function changeExperience(e: Experience) {
    await save({ experience: e, schoolAvailability: weekPatternFor(e, 'school'), vacationAvailability: weekPatternFor(e, 'vacation') }, 'Nivel guardado · semana ajustada');
  }

  async function addVacation() {
    if (!vac.start || !vac.end) return setVacError('Indica inicio y fin.');
    if (vac.end < vac.start) return setVacError('La fecha de fin es anterior al inicio.');
    setVacError('');
    await save({ vacations: [...profile.vacations, { id: uid(), ...vac, label: vac.label.trim() || undefined }].sort((a, b) => a.start.localeCompare(b.start)) }, 'Periodo de vacaciones añadido');
    setVac({ start: '', end: '', label: '' });
  }

  async function restore(f: File | undefined) {
    if (!f) return;
    try {
      const backup = parseBackup(await f.text());
      setBusy(true);
      await data.importData(backup);
      toast(`Copia restaurada: ${backup.activities?.length ?? 0} actividades`);
    } catch (e: any) {
      toast(e?.message ?? 'No se pudo restaurar la copia', 'error');
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  }

  const syncText = data.mode === 'cloud' ? (data.pending ? `${data.pending} cambios pendientes de sincronizar (se enviarán al recuperar conexión)` : 'Todo sincronizado') : 'Tus datos se guardan solo en este navegador.';

  return (
    <>
      <PageHeader eyebrow="Perfil" title="Tu perfil" subtitle="Todos tus datos son editables y privados." />
      <div className="space-y-6">
        <Section title="Datos personales" description="La altura y el peso son opcionales. El peso solo se usa para estimar calorías.">
          <Field label="Nombre" htmlFor="pr-name" error={errors.name}><Input id="pr-name" value={draft.name} onChange={(e) => editPersonal({ ...draft, name: e.target.value })} onBlur={flushPersonal} maxLength={40} autoComplete="given-name" invalid={!!errors.name} /></Field>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Edad" htmlFor="pr-age" error={errors.age} optional><Input id="pr-age" inputMode="numeric" value={draft.age} onChange={(e) => editPersonal({ ...draft, age: e.target.value })} onBlur={flushPersonal} invalid={!!errors.age} /></Field>
            <Field label="Altura" htmlFor="pr-h" error={errors.height} optional><Input id="pr-h" inputMode="numeric" value={draft.height} onChange={(e) => editPersonal({ ...draft, height: e.target.value })} onBlur={flushPersonal} suffix="cm" invalid={!!errors.height} /></Field>
            <Field label="Peso" htmlFor="pr-w" error={errors.weight} optional><Input id="pr-w" inputMode="decimal" value={draft.weight} onChange={(e) => editPersonal({ ...draft, weight: e.target.value })} onBlur={flushPersonal} suffix="kg" invalid={!!errors.weight} /></Field>
          </div>
          <p className="text-sm text-muted" role="status" aria-live="polite" data-testid="save-state">
            {saveState === 'saving' ? 'Guardando…' : saveState === 'saved' ? <span className="text-ink">✓ Guardado en este dispositivo</span> : saveState === 'error' ? <span className="text-danger">No se pudo guardar. Inténtalo de nuevo.</span> : 'Los cambios se guardan automáticamente.'}
          </p>
        </Section>

        <Section title="Preferencias de entrenamiento" description="Tu entrenador parte de aquí cuando aún no hay suficientes datos.">
          <Field label="Experiencia" htmlFor="pr-exp">
            <Select id="pr-exp" value={profile.experience} onChange={(e) => changeExperience(e.target.value as Experience)}>
              <option value="new">Empiezo de cero</option>
              <option value="returning">Vuelvo a correr / integrando el hábito</option>
              <option value="regular">Corro con regularidad</option>
            </Select>
          </Field>
          <p className="-mt-2 text-[13px] text-muted">{RUN_DAYS_LABEL[profile.experience]}</p>
          <Field label="Tipo de sesión preferido">
            <Segmented<ActivityType> value={profile.preferredType} onChange={(v) => save({ preferredType: v })} className="w-full" options={[{ value: 'run', label: 'Carrera' }, { value: 'run_walk', label: 'Combinada' }, { value: 'walk', label: 'Caminata' }]} />
          </Field>
          <Field label="Momento preferido" htmlFor="pr-time">
            <Select id="pr-time" value={profile.preferredTime ?? 'any'} onChange={(e) => save({ preferredTime: e.target.value as P['preferredTime'] })}>
              <option value="any">Indiferente</option>
              <option value="morning">Mañana</option>
              <option value="midday">Mediodía</option>
              <option value="evening">Tarde</option>
            </Select>
          </Field>
        </Section>

        <Section title="Tu semana" description="Elige qué días corres, cuáles estiras y cuáles descansas. Tienes una semana para el periodo escolar y otra para vacaciones. Se guarda al momento.">
          <Segmented value={availTab} onChange={setAvailTab} options={[{ value: 'school', label: 'Periodo escolar' }, { value: 'vacation', label: 'Vacaciones' }]} />
          <AvailabilityEditor
            value={availTab === 'school' ? profile.schoolAvailability : profile.vacationAvailability}
            onChange={(v) => updateProfile(availTab === 'school' ? { schoolAvailability: v } : { vacationAvailability: v }).catch(() => undefined)}
          />
          <Button variant="secondary" size="sm" onClick={() => applyPattern(profile.experience)}>Usar la semana recomendada para mi nivel</Button>
          <div className="border-t border-line/70 pt-5">
            <p className="mb-3 text-[13px] font-medium">Periodos de vacaciones</p>
            {profile.vacations.length ? (
              <ul className="mb-4 space-y-2">
                {profile.vacations.map((v) => (
                  <li key={v.id} className="flex items-center justify-between rounded-xl bg-sunken/60 px-4 py-2.5 text-sm">
                    <span>{v.label ? `${v.label} · ` : ''}{formatShortDate(v.start)} – {formatShortDate(v.end)} {v.start <= today() && v.end >= today() && <Badge tone="accent" className="ml-1">Ahora</Badge>}</span>
                    <IconButton label="Eliminar periodo" onClick={() => save({ vacations: profile.vacations.filter((x) => x.id !== v.id) }, 'Periodo eliminado')}><IconTrash size={16} /></IconButton>
                  </li>
                ))}
              </ul>
            ) : <p className="mb-4 text-sm text-muted">Sin periodos: se aplica siempre la disponibilidad escolar.</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Input type="date" value={vac.start} onChange={(e) => setVac({ ...vac, start: e.target.value })} aria-label="Inicio" />
              <Input type="date" value={vac.end} min={vac.start} onChange={(e) => setVac({ ...vac, end: e.target.value })} aria-label="Fin" />
              <Input value={vac.label} onChange={(e) => setVac({ ...vac, label: e.target.value })} placeholder="Navidad" aria-label="Nombre" maxLength={30} />
              <Button variant="secondary" onClick={addVacation}>Añadir</Button>
            </div>
            {vacError && <p className="mt-2 text-xs text-danger">{vacError}</p>}
          </div>
        </Section>

        <Section title="Unidades y visual">
          <Field label="Unidades de medida">
            <Segmented<UnitSystem> value={profile.units} onChange={(v) => save({ units: v })} options={[{ value: 'metric', label: 'Kilómetros' }, { value: 'imperial', label: 'Millas' }]} />
          </Field>
          <Field label="Tema">
            <Segmented<ThemeMode> value={profile.theme} onChange={(v) => save({ theme: v })} options={[{ value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }, { value: 'system', label: 'Sistema' }]} />
          </Field>
          <Toggle checked={profile.reduceMotion} onChange={(v) => save({ reduceMotion: v })} label="Reducir animaciones" />
          <Toggle checked={profile.estimateCalories} onChange={(v) => save({ estimateCalories: v })} label="Estimar calorías" description={profile.weightKg ? 'Estimación aproximada a partir de tu peso y la distancia. Siempre se muestra como estimación.' : 'Requiere indicar tu peso en Datos personales.'} />
        </Section>

        <Section title="Cuenta y sincronización" description={auth.enabled ? 'Con una cuenta, tus actividades se conservan aunque cambies de dispositivo.' : 'La sincronización en la nube no está configurada en esta instalación.'}>
          <p className="text-sm">{syncText}</p>
          {auth.session && <p className="text-sm text-muted">Sesión iniciada como <span className="text-ink">{auth.session.user.email}</span></p>}
          <div className="flex flex-wrap gap-2">
            {auth.session && <Button variant="secondary" onClick={auth.signOut}>Cerrar sesión</Button>}
            {auth.enabled && !auth.session && <Button variant="secondary" onClick={auth.leaveDeviceMode}>Iniciar sesión para sincronizar</Button>}
            {data.mode === 'cloud' && <Button variant="ghost" onClick={() => data.reload()}>Sincronizar ahora</Button>}
          </div>
          {!auth.enabled && <p className="text-xs text-muted">Consulta el README para activar Supabase. Mientras tanto, usa la copia de seguridad para trasladar tus datos.</p>}
        </Section>

        <Section title="Tus datos" description="Exporta una copia completa o restáurala en otro dispositivo. Nadie más tiene acceso a tus datos.">
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<IconDownload size={17} />} onClick={() => downloadFile(`running-club-copia-${today()}.json`, backupToJSON({ activities: data.activities, planned: data.planned, recovery: data.recovery, goals: data.goals, profile }), 'application/json')}>Descargar copia (JSON)</Button>
            <Button variant="secondary" icon={<IconUpload size={17} />} loading={busy} onClick={() => file.current?.click()}>Restaurar copia</Button>
            <input ref={file} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => restore(e.target.files?.[0])} />
          </div>
          <div className="border-t border-line/70 pt-5">
            <Button variant="danger" icon={<IconTrash size={17} />} onClick={() => setConfirmWipe(true)}>Borrar todos mis datos</Button>
            <p className="mt-2 text-xs text-muted">Elimina actividades, calendario, recuperación y objetivos{data.mode === 'cloud' ? ' de este dispositivo y de la nube' : ''}.</p>
          </div>
        </Section>
      </div>
      <ConfirmDialog
        open={confirmWipe}
        busy={busy}
        onCancel={() => setConfirmWipe(false)}
        onConfirm={async () => { setBusy(true); try { await data.wipeAll(); toast('Datos eliminados'); } finally { setBusy(false); setConfirmWipe(false); } }}
        title="¿Borrar todos tus datos?"
        text="Se eliminarán todas tus actividades, sesiones planificadas, registros de recuperación y objetivos. Te recomendamos descargar antes una copia. Esta acción no se puede deshacer."
        confirmLabel="Borrar todo"
      />
    </>
  );
}
