import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { IconCalendar, IconChart, IconCoach, IconDots, IconHome, IconList, IconLeaf, IconPlay, IconTarget, IconUser } from './icons';
import { cx } from './ui';
import { useData } from '../state/data';
import { useAuth } from '../state/auth';
import { getTracker, activeMs } from '../lib/live';
import { formatDuration } from '../lib/format';

export const NAV = [
  { to: '/', label: 'Inicio', icon: IconHome, end: true },
  { to: '/entrenar', label: 'Entrenar', icon: IconPlay },
  { to: '/actividad', label: 'Actividad', icon: IconList },
  { to: '/evolucion', label: 'Mi evolución', icon: IconChart },
  { to: '/entrenador', label: 'Mi entrenador', icon: IconCoach },
  { to: '/calendario', label: 'Calendario', icon: IconCalendar },
  { to: '/recuperacion', label: 'Recuperación', icon: IconLeaf },
  { to: '/objetivos', label: 'Objetivos', icon: IconTarget },
  { to: '/perfil', label: 'Perfil', icon: IconUser },
];

function Logo({ compact }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Running Club — inicio">
      <svg width="30" height="30" viewBox="0 0 512 512" aria-hidden="true">
        <rect width="512" height="512" rx="112" fill="#FFFFFF" />
        <circle cx="256" cy="256" r="150" fill="none" stroke="#E30613" strokeWidth="22" />
        <path d="M196 322 L246 186 L282 268 L316 220" fill="none" stroke="#000000" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {!compact && <span className="text-[13px] font-semibold tracking-[0.28em] text-white">RUNNING <span className="text-[#E30613]">CLUB</span></span>}
    </Link>
  );
}

function LivePill() {
  const tracker = getTracker();
  const s = useSyncExternalStore(tracker.subscribe, () => tracker.snapshot);
  const [, setTick] = useState(0);
  const loc = useLocation();
  useEffect(() => {
    if (s.status !== 'running') return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [s.status]);
  if (loc.pathname === '/entrenar' || (s.status !== 'running' && s.status !== 'paused')) return null;
  return (
    <Link to="/entrenar" className="fixed left-1/2 top-3 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm text-canvas shadow-lift animate-fade-up pt-safe lg:left-auto lg:right-6 lg:translate-x-0">
      <span className={cx('h-2 w-2 rounded-full bg-accent', s.status === 'running' && 'animate-pulse2')} />
      {s.status === 'running' ? 'Entrenando' : 'En pausa'} · <span className="tnum">{formatDuration(activeMs(s) / 1000)}</span>
    </Link>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const [more, setMore] = useState(false);
  const loc = useLocation();
  const { profile, mode, pending } = useData();
  const auth = useAuth();
  useEffect(() => {
    setMore(false);
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);

  const mobileMain = [NAV[0], NAV[2], NAV[1], NAV[3]];
  const moreItems = NAV.filter((n) => !mobileMain.includes(n));
  const moreActive = moreItems.some((n) => loc.pathname.startsWith(n.to));

  return (
    <div className="min-h-dvh">
      <LivePill />
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-black px-5 py-7 text-white lg:flex">
        <div className="px-2"><Logo /></div>
        <nav className="mt-10 flex flex-1 flex-col gap-0.5" aria-label="Principal">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                cx(
                  'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition-all duration-200',
                  isActive ? 'bg-white/10 font-medium text-white' : 'text-white/60 hover:bg-white/5 hover:text-white',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <n.icon size={19} className={isActive ? 'text-[#FF1F1F]' : ''} />
                  {n.label}
                  {n.to === '/entrenar' && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#FF1F1F]" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="rounded-2xl border border-white/15 px-4 py-3 text-xs text-white/60">
          <p className="font-medium text-white">{profile.name || 'Mi club'}</p>
          <p className="mt-0.5">
            {mode === 'cloud' ? (pending ? `Sincronizando · ${pending} pendientes` : 'Sincronizado en la nube') : auth.enabled ? 'Solo en este dispositivo' : 'Datos guardados en este dispositivo'}
          </p>
        </div>
      </aside>

      <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-8 sm:px-6 lg:pl-[calc(16rem+2.5rem)] lg:pr-10 lg:pt-12 lg:pb-16 pt-safe">
        <div key={loc.pathname} className="animate-fade-in">{children}</div>
      </main>

      {/* Mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 bg-black text-white pb-safe lg:hidden" aria-label="Principal">
        <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 pt-1.5">
          {mobileMain.slice(0, 2).map((n) => <BottomItem key={n.to} {...n} />)}
          <NavLink to="/entrenar" className="-mt-5 flex flex-col items-center gap-1 pb-2" aria-label="Entrenar">
            {({ isActive }) => (
              <>
                <span className={cx('flex h-14 w-14 items-center justify-center rounded-full shadow-lift transition-transform duration-200 active:scale-95', isActive ? 'bg-[#E30613] text-white ring-4 ring-white' : 'bg-[#E30613] text-white')}>
                  <IconPlay size={24} />
                </span>
                <span className={cx('text-[10.5px]', isActive ? 'font-medium text-white' : 'text-white/60')}>Entrenar</span>
              </>
            )}
          </NavLink>
          <BottomItem {...mobileMain[3]} label="Evolución" />
          <button type="button" onClick={() => setMore(true)} className={cx('flex flex-col items-center gap-1 py-2', moreActive ? 'text-white' : 'text-white/60')} aria-haspopup="dialog">
            <IconDots size={22} className={moreActive ? 'text-[#FF1F1F]' : ''} />
            <span className={cx('text-[10.5px]', moreActive && 'font-medium')}>Más</span>
          </button>
        </div>
      </nav>

      {more && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Más secciones">
          <div className="absolute inset-0 bg-ink/25 backdrop-blur-[2px] animate-fade-in" onClick={() => setMore(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface p-5 pb-safe shadow-lift animate-sheet-up">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
            <div className="grid grid-cols-3 gap-2 pb-4">
              {moreItems.map((n) => (
                <NavLink key={n.to} to={n.to} className={({ isActive }) => cx('flex flex-col items-center gap-2 rounded-2xl px-2 py-4 text-[12.5px] transition-colors', isActive ? 'bg-black text-white' : 'bg-sunken text-ink hover:bg-line')}>
                  <n.icon size={22} />
                  {n.label}
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BottomItem({ to, label, icon: Icon, end }: { to: string; label: string; icon: (p: any) => JSX.Element; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => cx('flex flex-col items-center gap-1 py-2 transition-colors', isActive ? 'text-white' : 'text-white/60')}>
      {({ isActive }) => (
        <>
          <Icon size={22} className={isActive ? 'text-[#FF1F1F]' : ''} />
          <span className={cx('text-[10.5px]', isActive && 'font-medium')}>{label}</span>
        </>
      )}
    </NavLink>
  );
}
