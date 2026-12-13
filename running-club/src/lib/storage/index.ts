import { LocalStore, COLLECTIONS } from './local';
import { SyncedStore } from './supabase';
import type { AppData, CollectionName, Profile } from '../types';

export interface Repo {
  mode: 'local' | 'cloud';
  load(): Promise<AppData>;
  upsert(col: CollectionName, item: { id: string; updatedAt: string }): Promise<void>;
  remove(col: CollectionName, id: string): Promise<void>;
  setProfile(p: Profile): Promise<void>;
  /** merges a backup in (items with the same id are overwritten) */
  importData(data: Partial<AppData>): Promise<void>;
  wipe(): Promise<void>;
  pending(): Promise<number>;
  flush(): Promise<void>;
}

export function localRepo(scope = 'local'): Repo {
  const s = new LocalStore(scope);
  return {
    mode: 'local',
    load: () => s.loadAll(),
    upsert: (c, i) => s.upsert(c, i),
    remove: (c, id) => s.remove(c, id),
    setProfile: (p) => s.setProfile(p),
    async importData(data) {
      for (const c of COLLECTIONS) for (const it of (data[c] ?? []) as any[]) await s.upsert(c, it);
      if (data.profile) await s.setProfile(data.profile);
    },
    wipe: () => s.clear(),
    pending: async () => 0,
    flush: async () => {},
  };
}

export function cloudRepo(store: SyncedStore): Repo {
  return {
    mode: 'cloud',
    load: () => store.sync().catch(() => store.local.loadAll()),
    upsert: (c, i) => store.upsert(c, i),
    remove: (c, id) => store.remove(c, id),
    setProfile: (p) => store.setProfile(p),
    async importData(data) {
      for (const c of COLLECTIONS) for (const it of (data[c] ?? []) as any[]) await store.upsert(c, it);
      if (data.profile) await store.setProfile(data.profile);
    },
    async wipe() {
      const all = await store.local.loadAll();
      for (const c of COLLECTIONS) for (const it of all[c] as any[]) await store.remove(c, it.id);
    },
    pending: () => store.pendingCount(),
    flush: () => store.flush(),
  };
}
