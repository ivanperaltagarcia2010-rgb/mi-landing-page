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

// ── Doble guardado ────────────────────────────────────────────────────────
// Cada escritura va primero a localStorage (síncrono: sobrevive aunque se
// cierre la pestaña al instante) y después a IndexedDB. Si IndexedDB falla o
// llega vacío (navegación privada, borrado parcial), se recupera la copia
// espejo de localStorage y se vuelve a escribir en IndexedDB.
const MIRROR = 'rc:m:';

function mirrorValue(name: string, v: unknown): unknown {
  // los puntos GPS pueden ocupar mucho: el espejo guarda las actividades sin la ruta
  if (name.endsWith(':activities') && Array.isArray(v)) return v.map(({ track, ...rest }: any) => rest);
  return v;
}

export function mirrorWrite(key: string, v: unknown): boolean {
  try {
    if (v === undefined) localStorage.removeItem(MIRROR + key);
    else localStorage.setItem(MIRROR + key, JSON.stringify(mirrorValue(key, v)));
    return true;
  } catch {
    return false; // cuota llena o almacenamiento bloqueado
  }
}

export function mirrorRead<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(MIRROR + key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

async function readKey<T>(key: string): Promise<T | undefined> {
  let v: T | undefined;
  let idbOk = true;
  try { v = (await get(key, db())) as T | undefined; } catch { idbOk = false; }
  const m = mirrorRead<T>(key);
  if (v === undefined && m !== undefined) {
    if (idbOk) set(key, m, db()).catch(() => undefined); // repara IndexedDB
    return m;
  }
  // perfil: si el espejo es más reciente (p. ej. se cerró la app antes de que IndexedDB terminase), gana el espejo
  if (key.endsWith(':profile') && m && v && String((m as any).updatedAt ?? '') > String((v as any).updatedAt ?? '')) {
    set(key, m, db()).catch(() => undefined);
    return m;
  }
  return v;
}

async function writeKey(key: string, v: unknown): Promise<void> {
  const mirrored = mirrorWrite(key, v);
  try {
    await set(key, v, db());
  } catch (e) {
    if (!mirrored) throw e; // ni IndexedDB ni localStorage: avisar al usuario
  }
}

/** Pide al navegador que no borre los datos de la app bajo presión de espacio. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export class LocalStore {
  constructor(readonly scope: string) {}

  private key(name: string) {
    return `${this.scope}:${name}`;
  }

  async getCollection<T extends Item>(name: CollectionName): Promise<T[]> {
    return (await readKey<T[]>(this.key(name))) ?? [];
  }

  async setCollection<T extends Item>(name: CollectionName, items: T[]): Promise<void> {
    await writeKey(this.key(name), items);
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
    return normalizeProfile(await readKey<Partial<Profile>>(this.key('profile')));
  }

  async setProfile(p: Profile): Promise<void> {
    await writeKey(this.key('profile'), p);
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
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(MIRROR + this.scope + ':')) localStorage.removeItem(k);
      }
    } catch { /* ignore */ }
    const all = (await keys(db())) as string[];
    await Promise.all(all.filter((k) => String(k).startsWith(this.scope + ':')).map((k) => del(k, db())));
  }

  // generic small values (outbox, flags)
  async getValue<T>(name: string): Promise<T | undefined> {
    return readKey<T>(this.key(name));
  }
  async setValue<T>(name: string, v: T): Promise<void> {
    await writeKey(this.key(name), v);
  }
}
