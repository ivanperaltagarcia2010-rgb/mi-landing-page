import { createStore, get, set, del, keys, type UseStore } from 'idb-keyval';
import { normalizeProfile } from '../defaults';
import type { AppData, CollectionName, Profile } from '../types';

// IndexedDB storage (larger quota than localStorage, holds GPS tracks comfortably).
// Each "scope" is an isolated namespace: 'local' for device-only mode, or the
// Supabase user id when signed in, so two accounts never mix data on one device.

export const COLLECTIONS: CollectionName[] = ['activities', 'planned', 'recovery', 'goals'];

type Item = { id: string; updatedAt: string };

let store: UseStore | undefined;
function db(): UseStore {
  if (!store) store = createStore('running-club', 'kv');
  return store;
}

export class LocalStore {
  constructor(readonly scope: string) {}

  private key(name: string) {
    return `${this.scope}:${name}`;
  }

  async getCollection<T extends Item>(name: CollectionName): Promise<T[]> {
    return ((await get(this.key(name), db())) as T[] | undefined) ?? [];
  }

  async setCollection<T extends Item>(name: CollectionName, items: T[]): Promise<void> {
    await set(this.key(name), items, db());
  }

  async upsert<T extends Item>(name: CollectionName, item: T): Promise<void> {
    const list = await this.getCollection<T>(name);
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = item; else list.push(item);
    await this.setCollection(name, list);
  }

  async remove(name: CollectionName, id: string): Promise<void> {
    const list = await this.getCollection<Item>(name);
    await this.setCollection(name, list.filter((x) => x.id !== id));
  }

  async getProfile(): Promise<Profile> {
    return normalizeProfile((await get(this.key('profile'), db())) as Partial<Profile> | undefined);
  }

  async setProfile(p: Profile): Promise<void> {
    await set(this.key('profile'), p, db());
  }

  async loadAll(): Promise<AppData> {
    const [activities, planned, recovery, goals, profile] = await Promise.all([
      this.getCollection<any>('activities'),
      this.getCollection<any>('planned'),
      this.getCollection<any>('recovery'),
      this.getCollection<any>('goals'),
      this.getProfile(),
    ]);
    return { activities, planned, recovery, goals, profile };
  }

  async replaceAll(data: AppData): Promise<void> {
    await Promise.all([
      ...COLLECTIONS.map((c) => this.setCollection(c, data[c] as Item[])),
      this.setProfile(data.profile),
    ]);
  }

  async hasData(): Promise<boolean> {
    const lists = await Promise.all(COLLECTIONS.map((c) => this.getCollection(c)));
    return lists.some((l) => l.length > 0);
  }

  async clear(): Promise<void> {
    const all = (await keys(db())) as string[];
    await Promise.all(all.filter((k) => String(k).startsWith(this.scope + ':')).map((k) => del(k, db())));
  }

  // generic small values (outbox, flags)
  async getValue<T>(name: string): Promise<T | undefined> {
    return (await get(this.key(name), db())) as T | undefined;
  }
  async setValue<T>(name: string, v: T): Promise<void> {
    await set(this.key(name), v, db());
  }
}
