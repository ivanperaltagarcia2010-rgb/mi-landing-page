import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Route, Routes, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './state/auth';
import { DataProvider, useData } from './state/data';
import { ToastProvider } from './state/toast';
import { AppLayout } from './components/Layout';
import { Button, EmptyState, Spinner } from './components/ui';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Onboarding from './pages/Onboarding';

const Train = lazy(() => import('./pages/Train'));
const Activities = lazy(() => import('./pages/Activities'));
const ActivityDetail = lazy(() => import('./pages/ActivityDetail'));
const Evolution = lazy(() => import('./pages/Evolution'));
const Coach = lazy(() => import('./pages/Coach'));
const CalendarPage = lazy(() => import('./pages/Calendar'));
const Recovery = lazy(() => import('./pages/Recovery'));
const Goals = lazy(() => import('./pages/Goals'));
const ProfilePage = lazy(() => import('./pages/Profile'));

function Loading({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted" role="status">
      <Spinner />
      <span className="text-sm">{label}</span>
    </div>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(error); }
  render() {
    if (this.state.error) {
      return (
        <EmptyState
          title="Algo no ha ido bien"
          text="Ha ocurrido un error inesperado en esta pantalla. Tus datos guardados no se han visto afectados."
          action={<Button onClick={() => { this.setState({ error: null }); location.reload(); }}>Recargar</Button>}
        />
      );
    }
    return this.props.children;
  }
}

/** Applies theme, accent and motion preferences to <html>. */
function ThemeSync() {
  const { profile } = useData();
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = profile.theme === 'dark' || (profile.theme === 'system' && mq.matches);
      root.classList.toggle('dark', dark);
      root.dataset.accent = profile.accent;
      root.classList.toggle('reduce-motion', profile.reduceMotion);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1A1715' : '#FAF7F2');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [profile.theme, profile.accent, profile.reduceMotion]);
  return null;
}

function Gate() {
  const auth = useAuth();
  if (!auth.ready) return <Loading />;
  if (auth.enabled && !auth.session && !auth.deviceMode) return <Login />;
  return (
    <DataProvider>
      <ThemeSync />
      <DataGate />
    </DataProvider>
  );
}

function DataGate() {
  const { status, error, reload, profile } = useData();
  if (status === 'loading' && !profile.onboarded) return <Loading label="Preparando tu club…" />;
  if (status === 'error') return <EmptyState title="No se pudieron cargar tus datos" text={error} action={<Button onClick={reload}>Reintentar</Button>} />;
  if (!profile.onboarded) return <Onboarding />;
  return (
    <AppLayout>
      <ErrorBoundary>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/entrenar" element={<Train />} />
            <Route path="/actividad" element={<Activities />} />
            <Route path="/actividad/:id" element={<ActivityDetail />} />
            <Route path="/evolucion" element={<Evolution />} />
            <Route path="/entrenador" element={<Coach />} />
            <Route path="/calendario" element={<CalendarPage />} />
            <Route path="/recuperacion" element={<Recovery />} />
            <Route path="/objetivos" element={<Goals />} />
            <Route path="/perfil" element={<ProfilePage />} />
            <Route path="*" element={<EmptyState title="Página no encontrada" action={<Link to="/" className="link">Volver al inicio</Link>} />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </AppLayout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </ToastProvider>
  );
}
