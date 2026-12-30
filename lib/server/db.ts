import type { Group, Hangout } from "../types.ts";

/** A group as saved. `meId` is blank here: it depends on who's asking. */
export type Stored = Group & { trash: { hangout: Hangout; at: number }[] };
export type Row = { data: Stored; version: number; invite: string };
export type Key = { hash: string; kind: "device" | "link"; groupId: string; memberId: string };

export interface Db {
  get(id: string): Promise<Row | null>;
  byInvite(invite: string): Promise<Row | null>;
  insert(data: Stored, invite: string): Promise<void>;
  /** Saves only if nobody else has since `version`. Returns whether it did. */
  update(id: string, data: Stored, version: number): Promise<boolean>;
  remove(id: string): Promise<void>;
  setInvite(id: string, invite: string): Promise<void>;
  putKey(key: Key): Promise<void>;
  keys(hash: string, kind: Key["kind"]): Promise<Key[]>;
  dropKeys(groupId: string, memberId: string, kind?: Key["kind"]): Promise<void>;
}

type Tables = { groups: Record<string, Row>; keys: Key[] };

/** Plain objects, loaded and saved around each call. For tests and for running on one computer. */
export function simpleDb(load: () => Tables, save: (t: Tables) => void): Db {
  const read = <T>(fn: (t: Tables) => T) => Promise.resolve(structuredClone(fn(load())));
  const write = <T>(fn: (t: Tables) => T) => {
    const t = load();
    const out = fn(t);
    save(t);
    return Promise.resolve(out);
  };
  return {
    get: (id) => read((t) => t.groups[id] ?? null),
    byInvite: (invite) => read((t) => Object.values(t.groups).find((g) => g.invite === invite) ?? null),
    insert: (data, invite) => write((t) => void (t.groups[data.id] = { data: structuredClone(data), version: 1, invite })),
    update: (id, data, version) =>
      write((t) => {
        const row = t.groups[id];
        if (!row || row.version !== version) return false;
        t.groups[id] = { ...row, data: structuredClone(data), version: version + 1 };
        return true;
      }),
    remove: (id) => write((t) => { delete t.groups[id]; t.keys = t.keys.filter((k) => k.groupId !== id); }),
    setInvite: (id, invite) => write((t) => void (t.groups[id] && (t.groups[id].invite = invite))),
    putKey: (key) => write((t) => void (t.keys = [...t.keys.filter((k) => k.hash !== key.hash || k.groupId !== key.groupId), key])),
    keys: (hash, kind) => read((t) => t.keys.filter((k) => k.hash === hash && k.kind === kind)),
    dropKeys: (groupId, memberId, kind) => write((t) => void (t.keys = t.keys.filter((k) => k.groupId !== groupId || k.memberId !== memberId || (kind && k.kind !== kind)))),
  };
}

export function memoryDb(): Db {
  const tables: Tables = { groups: {}, keys: [] };
  return simpleDb(() => tables, () => {});
}
