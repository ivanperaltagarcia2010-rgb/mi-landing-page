import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Select, Spinner } from '../components/ui';
import { ActivityForm } from '../components/ActivityForm';
import { ActivityRow } from '../components/ActivityRow';
import { IconDownload, IconList, IconPlus, IconUpload } from '../components/icons';
import { filterActivities, sortByDateDesc, totals } from '../lib/stats';
import { formatMonth } from '../lib/dates';
import { distanceUnit, formatDistance, formatDurationHuman, TYPE_LABEL } from '../lib/format';
import { activitiesToCSV, backupToJSON, downloadFile } from '../lib/exporters';
import { parseFIT, parseGPX, ImportError, type ParsedTrack } from '../lib/importers';
import { activityFromTrack } from '../lib/activity';
import type { Activity, ActivityType } from '../lib/types';

export default function Activities() {
  const data = useData();
  const { activities, profile } = data;
  const u = profile.units;
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [type, setType] = useState<'' | ActivityType>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const creating = params.get('nueva') === '1';
  const importing = params.get('importar') === '1';
  const close = () => setParams({}, { replace: true });

  const list = useMemo(() => {
    const f = filterActivities(activities, { from: from || undefined, to: to || undefined, types: type ? [type] : undefined });
    const needle = q.trim().toLowerCase();
    return sortByDateDesc(needle ? f.filter((a) => `${a.title ?? ''} ${a.notes ?? ''}`.toLowerCase().includes(needle)) : f);
  }, [activities, type, from, to, q]);

  const groups = useMemo(() => {
    const m = new Map<string, Activity[]>();
    for (const a of list) {
      const k = a.date.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return [...m.entries()];
  }, [list]);

  const sum = totals(list);
  const filtered = Boolean(type || from || to || q);

  return (
    <>
      <PageHeader
        eyebrow="Actividad"
        title="Tus entrenamientos"
        subtitle="Registra, edita e importa tus sesiones. Todo tu historial, en orden cronológico."
        actions={
          <>
            <Button variant="secondary" icon={<IconUpload size={17} />} onClick={() => setParams({ importar: '1' })}>Importar</Button>
            <ExportMenu list={list} />
            <Button icon={<IconPlus size={18} />} onClick={() => setParams({ nueva: '1' })}>Nueva actividad</Button>
          </>
        }
      />

      <Card className="mb-6 p-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Select value={type} onChange={(e) => setType(e.target.value as any)} aria-label="Tipo">
            <option value="">Todos los tipos</option>
            <option value="run">Carrera</option>
            <option value="walk">Caminata</option>
            <option value="run_walk">Combinada</option>
          </Select>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Desde" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Hasta" />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en títulos y notas" aria-label="Buscar" />
        </div>
        {filtered && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
            <span>{list.length} actividades · {formatDistance(sum.distanceM, u, 1)} {distanceUnit(u)} · {formatDurationHuman(sum.movingTimeS)}</span>
            <button className="link" onClick={() => { setType(''); setFrom(''); setTo(''); setQ(''); }}>Limpiar filtros</button>
          </div>
        )}
      </Card>

      {data.status === 'loading' && !activities.length ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : !list.length ? (
        <Card>
          <EmptyState
            icon={<IconList size={24} />}
            title={filtered ? 'Sin resultados' : 'Aún no hay actividades'}
            text={filtered ? 'Ninguna actividad coincide con los filtros.' : 'Registra tu primera sesión o importa tus entrenamientos anteriores desde un archivo GPX o FIT.'}
            action={!filtered && <Button icon={<IconPlus size={18} />} onClick={() => setParams({ nueva: '1' })}>Registrar actividad</Button>}
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {groups.map(([month, acts]) => {
            const t = totals(acts);
            return (
              <Card key={month} className="p-2 sm:p-3">
                <div className="flex items-baseline justify-between px-3 pb-1 pt-2 sm:px-4">
                  <h2 className="display text-xl capitalize">{formatMonth(month + '-01')}</h2>
                  <span className="tnum text-xs text-muted">{acts.length} · {formatDistance(t.distanceM, u, 1)} {distanceUnit(u)} · {formatDurationHuman(t.movingTimeS)}</span>
                </div>
                {acts.map((a) => <ActivityRow key={a.id} a={a} units={u} />)}
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={creating} onClose={close} title="Nueva actividad" wide>
        <ActivityForm onCancel={close} onSaved={(a) => navigate(`/actividad/${a.id}`, { replace: true })} />
      </Modal>
      <ImportModal open={importing} onClose={close} />
    </>
  );
}

function ExportMenu({ list }: { list: Activity[] }) {
  const data = useData();
  const [open, setOpen] = useState(false);
  const stamp = new Date().toISOString().slice(0, 10);
  return (
    <>
      <Button variant="secondary" icon={<IconDownload size={17} />} onClick={() => setOpen(true)}>Exportar</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Exportar">
        <div className="space-y-3">
          <button className="w-full rounded-2xl border border-line p-4 text-left hover:bg-sunken/60" onClick={() => { downloadFile(`running-club-actividades-${stamp}.csv`, activitiesToCSV(sortByDateDesc(list)), 'text/csv;charset=utf-8'); setOpen(false); }}>
            <p className="font-medium">Actividades en CSV</p>
            <p className="mt-0.5 text-sm text-muted">{list.length} actividades (con los filtros actuales). Para Excel, Numbers o Google Sheets.</p>
          </button>
          <button className="w-full rounded-2xl border border-line p-4 text-left hover:bg-sunken/60" onClick={() => { downloadFile(`running-club-copia-${stamp}.json`, backupToJSON({ activities: data.activities, planned: data.planned, recovery: data.recovery, goals: data.goals, profile: data.profile }), 'application/json'); setOpen(false); }}>
            <p className="font-medium">Copia de seguridad completa en JSON</p>
            <p className="mt-0.5 text-sm text-muted">Actividades con recorridos, calendario, recuperación, objetivos y perfil. Se puede restaurar desde Perfil.</p>
          </button>
        </div>
      </Modal>
    </>
  );
}

interface Pending { file: string; parsed?: ParsedTrack; error?: string; type: ActivityType; duplicate?: boolean }

function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile, activities, saveActivity } = useData();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  useEffect(() => { if (!open) setItems([]); }, [open]);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setReading(true);
    const out: Pending[] = [];
    for (const f of Array.from(files)) {
      try {
        if (f.size > 30 * 1024 * 1024) throw new ImportError('Archivo demasiado grande (máx. 30 MB).');
        const ext = f.name.toLowerCase().split('.').pop();
        let parsed: ParsedTrack;
        if (ext === 'gpx') parsed = parseGPX(await f.text());
        else if (ext === 'fit') parsed = await parseFIT(await f.arrayBuffer());
        else throw new ImportError('Formato no compatible. Usa archivos .gpx o .fit.');
        const startT = parsed.track[0].t;
        const duplicate = activities.some((a) => a.track?.[0]?.t === startT);
        out.push({ file: f.name, parsed, type: parsed.type ?? 'run', duplicate });
      } catch (e) {
        out.push({ file: f.name, error: e instanceof ImportError ? e.message : 'No se pudo leer el archivo.', type: 'run' });
      }
    }
    setItems((prev) => [...prev, ...out]);
    setReading(false);
    if (input.current) input.current.value = '';
  }

  const previews = useMemo(
    () => items.map((it) => (it.parsed ? activityFromTrack({ track: it.parsed.track, type: it.type, source: it.file.toLowerCase().endsWith('.fit') ? 'fit' : 'gpx', profile, elapsedTimeS: it.parsed.elapsedTimeS, movingTimeS: it.parsed.movingTimeS, title: it.parsed.name }) : null)),
    [items, profile],
  );
  const valid = items.filter((it, i) => previews[i] && !it.duplicate).length;

  async function importAll() {
    setBusy(true);
    let n = 0;
    try {
      for (let i = 0; i < items.length; i++) {
        const a = previews[i];
        if (!a || items[i].duplicate) continue;
        await saveActivity(a);
        n++;
      }
      toast(`${n} ${n === 1 ? 'actividad importada' : 'actividades importadas'}`);
      onClose();
    } catch {
      /* toast already shown by the data layer */
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Importar actividades"
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={importAll} disabled={!valid} loading={busy}>Importar {valid || ''}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">Recupera tu historial desde Strava, Garmin Connect, Coros, Suunto, Polar u otras apps exportando cada actividad en formato <strong className="text-ink">GPX</strong> o <strong className="text-ink">FIT</strong>. Los archivos se procesan en tu dispositivo.</p>
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line px-6 py-8 text-center transition-colors hover:bg-sunken/60">
          {reading ? <Spinner /> : <IconUpload size={24} className="text-muted" />}
          <span className="text-sm font-medium">Seleccionar archivos .gpx o .fit</span>
          <span className="text-xs text-muted">Puedes elegir varios a la vez</span>
          <input ref={input} type="file" accept=".gpx,.fit,application/gpx+xml" multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} />
        </label>
        {items.length > 0 && (
          <ul className="divide-y divide-line/70 rounded-2xl border border-line">
            {items.map((it, i) => {
              const a = previews[i];
              return (
                <li key={i} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{it.parsed?.name || it.file}</p>
                    {a ? (
                      <p className="tnum text-xs text-muted">{a.date} · {a.startTime} · {formatDistance(a.distanceM, profile.units)} {distanceUnit(profile.units)} · {formatDurationHuman(a.movingTimeS)}</p>
                    ) : (
                      <p className="text-xs text-danger">{it.error}</p>
                    )}
                  </div>
                  {it.duplicate && <Badge tone="warn">Ya importada</Badge>}
                  {a && !it.duplicate && (
                    <Select id={`imp-${i}`} value={it.type} onChange={(e) => setItems((prev) => prev.map((x, j) => (j === i ? { ...x, type: e.target.value as ActivityType } : x)))} className="h-9 w-auto py-1 text-sm" aria-label="Tipo">
                        {(['run', 'walk', 'run_walk'] as ActivityType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
                      </Select>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs text-faint">Las actividades de cinta o interior sin GPS se pueden añadir con «Nueva actividad». Las sensaciones y el esfuerzo se pueden completar después editando cada actividad.</p>
      </div>
    </Modal>
  );
}
