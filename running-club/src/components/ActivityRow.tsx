import { Link } from 'react-router-dom';
import type { Activity, UnitSystem } from '../lib/types';
import { distanceUnit, formatDistance, formatDuration, formatPace, paceUnit, TYPE_LABEL } from '../lib/format';
import { relativeDay } from '../lib/dates';
import { averagePace } from '../lib/stats';
import { RouteSketch } from './RouteMap';
import { IconRun, IconWalk, IconChevronRight } from './icons';

export function TypeIcon({ type, size = 18 }: { type: Activity['type']; size?: number }) {
  return type === 'walk' ? <IconWalk size={size} /> : <IconRun size={size} />;
}

export function ActivityRow({ a, units }: { a: Activity; units: UnitSystem }) {
  return (
    <Link to={`/actividad/${a.id}`} className="group flex items-center gap-4 rounded-2xl px-3 py-3 transition-colors hover:bg-sunken/60 sm:px-4">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sunken text-muted">
        {a.track && a.track.length > 1 ? <RouteSketch track={a.track} className="h-10 w-10 text-accent" /> : <TypeIcon type={a.type} size={20} />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">{a.title || TYPE_LABEL[a.type]}</p>
        <p className="mt-0.5 truncate text-xs text-muted">
          {relativeDay(a.date)} · {a.startTime} · {TYPE_LABEL[a.type]}
          {a.pain && <span className="text-danger"> · molestias</span>}
        </p>
      </div>
      <div className="hidden text-right sm:block">
        <p className="tnum text-[15px]">{formatDistance(a.distanceM, units)} <span className="text-xs text-muted">{distanceUnit(units)}</span></p>
        <p className="tnum text-xs text-muted">{formatDuration(a.movingTimeS)} · {formatPace(averagePace(a), units)}{paceUnit(units)}</p>
      </div>
      <div className="text-right sm:hidden">
        <p className="tnum text-[15px]">{formatDistance(a.distanceM, units, 1)} {distanceUnit(units)}</p>
        <p className="tnum text-xs text-muted">{formatDuration(a.movingTimeS)}</p>
      </div>
      <IconChevronRight size={16} className="text-faint transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
