import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Modal, Stat } from '../components/ui';
import { ActivityForm } from '../components/ActivityForm';
import { RouteMap } from '../components/RouteMap';
import { SplitsTable } from '../components/SplitsTable';
import { RunWalkBar } from '../components/charts';
import { IconChevronLeft, IconEdit, IconTrash } from '../components/icons';
import { formatLongDate } from '../lib/dates';
import { distanceUnit, formatDistance, formatDuration, formatElevation, formatPace, paceUnit, FEELING_LABEL, RPE_LABEL, TYPE_LABEL } from '../lib/format';
import { activityBestEffort, averagePace, runWalkBreakdown } from '../lib/stats';

const SOURCE: Record<string, string> = { manual: 'Registro manual', live: 'Grabada con Running Club', gpx: 'Importada (GPX)', fit: 'Importada (FIT)' };

export default function ActivityDetail() {
  const { id } = useParams();
  const { activities, profile, deleteActivity } = useData();
  const toast = useToast();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const a = activities.find((x) => x.id === id);
  const u = profile.units;

  if (!a) return <EmptyState title="Actividad no encontrada" text="Puede que se haya eliminado." action={<Link to="/actividad" className="link">Volver a Actividad</Link>} />;

  const bestKm = activityBestEffort(a, 1000);
  const rw = a.type === 'run_walk' && a.segments?.length ? runWalkBreakdown([a]) : null;

  return (
    <>
      <Link to="/actividad" className="mb-5 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><IconChevronLeft size={16} /> Actividad</Link>
      <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between animate-fade-up">
        <div>
          <p className="eyebrow mb-2 first-letter:uppercase">{formatLongDate(a.date)} · {a.startTime}</p>
          <h1 className="display text-4xl sm:text-5xl">{a.title || TYPE_LABEL[a.type]}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone="accent">{TYPE_LABEL[a.type]}</Badge>
            <Badge>{SOURCE[a.source]}</Badge>
            {a.pain && <Badge tone="danger">Molestias registradas</Badge>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" icon={<IconEdit size={17} />} onClick={() => setEditing(true)}>Editar</Button>
          <Button variant="danger" icon={<IconTrash size={17} />} onClick={() => setConfirm(true)}>Eliminar</Button>
        </div>
      </header>

      <Card className="p-6 sm:p-7">
        <div className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-4">
          <Stat label="Distancia" value={formatDistance(a.distanceM, u)} unit={distanceUnit(u)} />
          <Stat label="Tiempo en movimiento" value={formatDuration(a.movingTimeS)} />
          <Stat label="Tiempo transcurrido" value={formatDuration(a.elapsedTimeS)} />
          <Stat label="Ritmo medio" value={formatPace(averagePace(a), u)} unit={paceUnit(u)} />
          <Stat label="Desnivel positivo" value={formatElevation(a.elevationGainM, u)} />
          <Stat label="Desnivel negativo" value={formatElevation(a.elevationLossM, u)} />
          <Stat label="Mejor km" value={bestKm ? formatDuration(bestKm) : '—'} hint={bestKm ? 'en esta sesión' : 'sin datos suficientes'} />
          <Stat label="Calorías" value={a.caloriesKcal != null ? `≈ ${a.caloriesKcal}` : '—'} unit={a.caloriesKcal != null ? 'kcal' : undefined} hint={a.caloriesKcal != null ? 'Estimación' : undefined} />
        </div>
        {(a.rpe || a.feeling) && (
          <div className="mt-7 flex flex-wrap gap-8 border-t border-line/70 pt-6">
            {a.rpe != null && <Stat label="Esfuerzo percibido" value={`${a.rpe}/10`} hint={RPE_LABEL[a.rpe]} />}
            {a.feeling && <Stat label="Sensaciones" value={FEELING_LABEL[a.feeling]} />}
          </div>
        )}
      </Card>

      {a.track && a.track.length > 1 && <RouteMap track={a.track} className="mt-6 h-80 border border-line" />}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="mb-3 text-[15px] font-medium">Ritmo por kilómetro</h2>
          <SplitsTable splits={a.splits ?? []} units={u} />
        </Card>
        <div className="space-y-6">
          {rw && (
            <Card className="p-6">
              <h2 className="mb-3 text-[15px] font-medium">Corriendo y caminando</h2>
              <RunWalkBar {...rw} />
            </Card>
          )}
          <Card className="p-6">
            <h2 className="mb-2 text-[15px] font-medium">Notas personales</h2>
            <p className="whitespace-pre-wrap text-sm text-muted">{a.notes || 'Sin notas.'}</p>
          </Card>
        </div>
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title="Editar actividad" wide>
        <ActivityForm initial={a} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); toast('Cambios guardados'); }} />
      </Modal>
      <ConfirmDialog
        open={confirm}
        busy={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setBusy(true);
          try {
            await deleteActivity(a.id);
            toast('Actividad eliminada');
            navigate('/actividad', { replace: true });
          } catch {
            setBusy(false);
          }
        }}
        title="¿Eliminar actividad?"
        text="Se eliminará de tu historial y dejará de contar en estadísticas y récords. Esta acción no se puede deshacer."
      />
    </>
  );
}
