import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { LocalStore, COLLECTIONS } from './local';
import { normalizeProfile } from '../defaults';
import type { AppData, CollectionName, Profile } from '../types';

// ───────────────────────────────────────────────────────────────
// Optional cloud sync with Supabase (Auth + Postgres with RLS).
// Enabled only when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
// exist at build time. The anon key is public by design; data is
// protected by Row Level Security (see supabase/schema.sql).
//
// Strategy: offline-first. IndexedDB is the source the UI reads;
// every write goes to IndexedDB first, then to Supabase. Failed
// writes wait in an outbox that is flushed when the connection
// returns. On start: flush outbox → pull → merge by updatedAt.
// Deletions are tombstones (deleted = true) so they propagate.
// ───────────────────────────────────────────────────────────────

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseEnabled = Boolean(url && anon);
export const supabase: SupabaseClient | null = supabaseEnabled ? createClient(url!, anon!, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

const TABLE: Record<CollectionName, string> = {
  activities: 'activities',
  planned: 'planned_sessions',
  recovery: 'recovery_logs',
  goals: 'goals',
};

type Item = { id: string; updatedAt: string };
type Op =
  | { op: 'upsert'; col: CollectionName; item: Item; deleted?: false }
  | { op: 'delete'; col: CollectionName; id: string; at: string }
  | { op: 'profile'; profile: Profile };

export class SyncedStore {
  readonly local: LocalStore;
  private flushing: Promise<void> | null = null;

  constructor(private client: SupabaseClient, private userId: string) {
    this.local = new LocalStore(userId);
  }

  private async outbox(): Promise<Op[]> {
    return (await this.local.getValue<Op[]>('outbox')) ?? [];
  }
  private async enqueue(op: Op) {
    const q = await this.outbox();
    q.push(op);
    await this.local.setValue('outbox', q);
  }
  async pendingCount(): Promise<number> {
    return (await this.outbox()).length;
  }

  private async send(op: Op): Promise<void> {
    if (op.op === 'upsert') {
      const { error } = await this.client.from(TABLE[op.col]).upsert(
        { id: op.item.id, user_id: this.userId, data: op.item, updated_at: op.item.updatedAt, deleted: false },
        { onConflict: 'user_id,id' },
      );
      if (error) throw error;
    } else if (op.op === 'delete') {
      const { error } = await this.client.from(TABLE[op.col]).upsert(
        { id: op.id, user_id: this.userId, data: {}, updated_at: op.at, deleted: true },
        { onConflict: 'user_id,id' },
      );
      if (error) throw error;
    } else {
      const { error } = await this.client.from('profiles').upsert({ user_id: this.userId, data: op.profile, updated_at: op.profile.updatedAt }, { onConflict: 'user_id' });
      if (error) throw error;
    }
  }

  /** Sends queued operations in order; stops at the first failure. */
  async flush(): Promise<void> {
    if (this.flushing) return this.flushing;
    this.flushing = (async () => {
      let q = await this.outbox();
      while (q.length) {
        try { await this.send(q[0]); } catch { break; }
        q = q.slice(1);
        await this.local.setValue('outbox', q);
      }
    })().finally(() => { this.flushing = null; });
    return this.flushing;
  }

  private async write(op: Op) {
    try {
      if ((await this.outbox()).length) throw new Error('queue not empty');
      await this.send(op);
    } catch {
      await this.enqueue(op);
    }
  }

  async upsert(col: CollectionName, item: Item) {
    await this.local.upsert(col, item);
    await this.write({ op: 'upsert', col, item });
  }

  async remove(col: CollectionName, id: string) {
    await this.local.remove(col, id);
    await this.write({ op: 'delete', col, id, at: new Date().toISOString() });
  }

  async setProfile(p: Profile) {
    await this.local.setProfile(p);
    await this.write({ op: 'profile', profile: p });
  }

  /** Pull everything from the cloud and merge with the local cache (last write wins). */
  async sync(): Promise<AppData> {
    await this.flush();
    const merged = await this.local.loadAll();
    for (const col of COLLECTIONS) {
      const { data, error } = await this.client.from(TABLE[col]).select('id,data,updated_at,deleted').eq('user_id', this.userId);
      if (error) throw error;
      const localList = merged[col] as Item[];
      const byId = new Map(localList.map((x) => [x.id, x]));
      const remoteIds = new Set<string>();
      for (const row of data ?? []) {
        remoteIds.add(row.id);
        const loc = byId.get(row.id);
        const remoteAt = String(row.updated_at);
        if (row.deleted) {
          if (loc && new Date(loc.updatedAt) <= new Date(remoteAt)) byId.delete(row.id);
          else if (loc) await this.write({ op: 'upsert', col, item: loc });
        } else if (!loc || new Date(loc.updatedAt) < new Date(remoteAt)) {
          byId.set(row.id, row.data as Item);
        } else if (new Date(loc.updatedAt) > new Date(remoteAt)) {
          await this.write({ op: 'upsert', col, item: loc });
        }
      }
      // local items the cloud has never seen (created offline before first sync)
      for (const item of byId.values()) if (!remoteIds.has(item.id)) await this.write({ op: 'upsert', col, item });
      const list = [...byId.values()];
      await this.local.setCollection(col, list);
      (merged as any)[col] = list;
    }
    const { data: prof, error: pErr } = await this.client.from('profiles').select('data,updated_at').eq('user_id', this.userId).maybeSingle();
    if (pErr) throw pErr;
    if (prof && new Date(prof.updated_at) > new Date(merged.profile.updatedAt)) {
      merged.profile = normalizeProfile(prof.data as Partial<Profile>);
      await this.local.setProfile(merged.profile);
    } else if (!prof || new Date(prof.updated_at) < new Date(merged.profile.updatedAt)) {
      await this.write({ op: 'profile', profile: merged.profile });
    }
    return merged;
  }

  /** Copies data created in device-only mode into this account (union by id). */
  async adoptLocal(from: LocalStore): Promise<number> {
    let n = 0;
    for (const col of COLLECTIONS) {
      const items = await from.getCollection<Item>(col);
      const mine = new Set((await this.local.getCollection<Item>(col)).map((x) => x.id));
      for (const it of items) if (!mine.has(it.id)) { await this.upsert(col, it); n++; }
    }
    return n;
  }
}
