import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from './auth';
import { useToast } from './toast';
import { cloudRepo, localRepo, type Repo } from '../lib/storage';
import { LocalStore } from '../lib/storage/local';
import { SyncedStore, supabase } from '../lib/storage/supabase';
import { defaultProfile } from '../lib/defaults';
import { nowISO } from '../lib/activity';
import type { Activity, AppData, CollectionName, Goal, PlannedSession, Profile, RecoveryLog } from '../lib/types';

type Status = 'loading' | 'ready' | 'error';

interface DataApi extends AppData {
  status: Status;
  error: string | null;
  mode: 'local' | 'cloud';
  pending: number;
  reload: () => Promise<void>;
  saveActivity: (a: Activity) => Promise<void>;
  deleteActivity: (id: string) => Promise<void>;
  savePlanned: (p: PlannedSession) => Promise<void>;
  deletePlanned: (id: string) => Promise<void>;
  saveRecovery: (r: RecoveryLog) => Promise<void>;
  deleteRecovery: (id: string) => Promise<void>;
  saveGoal: (g: Goal) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  importData: (d: Partial<AppData>) => Promise<void>;
  wipeAll: () => Promise<void>;
}

const Ctx = createContext<DataApi>(null as unknown as DataApi);

const EMPTY: AppData = { activities: [], planned: [], recovery: [], goals: [], profile: defaultProfile() };

export function DataProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const toast = useToast();
  const [data, setDataState] = useState<AppData>(EMPTY);
  // siempre la versión más reciente, para que dos guardados seguidos no se pisen
  const dataRef = useRef<AppData>(EMPTY);
  const setData = useCallback((next: AppData | ((d: AppData) => AppData)) => {
    dataRef.current = typeof next === 'function' ? (next as (d: AppData) => AppData)(dataRef.current) : next;
    setDataState(dataRef.current);
  }, []);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const userId = session?.user.id;

  const repo: Repo = useMemo(() => {
    if (userId && supabase) return cloudRepo(new SyncedStore(supabase, userId));
    return localRepo('local');
  }, [userId]);
  const repoRef = useRef(repo);
  repoRef.current = repo;

  const refreshPending = useCallback(async () => setPending(await repoRef.current.pending()), []);

  const reload = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      // first sign-in on a device that was used without an account: bring that data along
      if (userId && supabase) {
        const device = new LocalStore('local');
        if (await device.hasData()) {
          const synced = new SyncedStore(supabase, userId);
          await synced.sync().catch(() => undefined);
          const n = await synced.adoptLocal(device);
          if (n > 0) toast(`${n} registros de este dispositivo se han guardado en tu cuenta`, 'info');
          await device.clear();
        }
      }
      const loaded = await repo.load();
      setData(loaded);
      setStatus('ready');
      refreshPending();
    } catch (e) {
      console.error(e);
      setError('No se pudieron cargar tus datos. Comprueba que el navegador permite el almacenamiento local.');
      setStatus('error');
    }
  }, [repo, userId, toast, refreshPending, setData]);

  useEffect(() => { reload(); }, [reload]);

  // flush pending cloud writes when the connection comes back
  useEffect(() => {
    const onOnline = async () => { await repoRef.current.flush(); refreshPending(); };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [refreshPending]);

  const guarded = useCallback(
    async (fn: () => Promise<void>, optimistic: (d: AppData) => AppData) => {
      const prev = dataRef.current;
      setData(optimistic);
      try {
        await fn();
        refreshPending();
      } catch (e) {
        console.error(e);
        setData(prev);
        toast('No se pudo guardar el cambio. Inténtalo de nuevo.', 'error');
        throw e;
      }
    },
    [setData, toast, refreshPending],
  );

  const upsertIn = <T extends { id: string }>(list: T[], item: T) => {
    const i = list.findIndex((x) => x.id === item.id);
    if (i < 0) return [...list, item];
    const copy = list.slice();
    copy[i] = item;
    return copy;
  };

  const saver = <K extends CollectionName>(col: K) => async (item: AppData[K][number]) => {
    const stamped = { ...item, updatedAt: nowISO() } as AppData[K][number];
    await guarded(() => repo.upsert(col, stamped as any), (d) => ({ ...d, [col]: upsertIn(d[col] as any[], stamped) }));
  };
  const remover = (col: CollectionName) => async (id: string) => {
    await guarded(() => repo.remove(col, id), (d) => ({ ...d, [col]: (d[col] as any[]).filter((x) => x.id !== id) }));
  };

  const api: DataApi = {
    ...data,
    status,
    error,
    mode: repo.mode,
    pending,
    reload,
    saveActivity: saver('activities'),
    deleteActivity: async (id) => {
      // unlink from any planned session that referenced it
      const linked = dataRef.current.planned.filter((p) => p.activityId === id);
      await remover('activities')(id);
      for (const p of linked) await saver('planned')({ ...p, activityId: undefined, status: 'planned' });
    },
    savePlanned: saver('planned'),
    deletePlanned: remover('planned'),
    saveRecovery: saver('recovery'),
    deleteRecovery: remover('recovery'),
    saveGoal: saver('goals'),
    deleteGoal: remover('goals'),
    updateProfile: async (patch) => {
      const p = { ...dataRef.current.profile, ...patch, updatedAt: nowISO() };
      await guarded(() => repo.setProfile(p), (d) => ({ ...d, profile: p }));
    },
    importData: async (d) => {
      await repo.importData(d);
      await reload();
    },
    wipeAll: async () => {
      await repo.wipe();
      await repo.setProfile({ ...defaultProfile(), name: data.profile.name, onboarded: true, updatedAt: nowISO() });
      await reload();
    },
  };

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export const useData = () => useContext(Ctx);
