import { createClient } from "@supabase/supabase-js";
import type { Db, Key, Row } from "./db.ts";

const fail = (error: { message: string } | null) => {
  if (error) throw new Error(`Database: ${error.message}`);
};

export function supabaseDb(url: string, secret: string): Db {
  const client = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const groups = () => client.from("hs_groups");
  const keys = () => client.from("hs_keys");

  async function one(column: "id" | "invite", value: string): Promise<Row | null> {
    const { data, error } = await groups().select("data, version, invite").eq(column, value).maybeSingle();
    fail(error);
    return data as Row | null;
  }

  return {
    get: (id) => one("id", id),
    byInvite: (invite) => one("invite", invite),
    async insert(data, invite) {
      fail((await groups().insert({ id: data.id, data, invite })).error);
    },
    async update(id, data, version) {
      const res = await groups().update({ data, version: version + 1, updated_at: new Date().toISOString() }).eq("id", id).eq("version", version).select("id");
      fail(res.error);
      return res.data!.length === 1;
    },
    async remove(id) {
      fail((await groups().delete().eq("id", id)).error); // its keys go with it
    },
    async setInvite(id, invite) {
      fail((await groups().update({ invite }).eq("id", id)).error);
    },
    async putKey(k) {
      fail((await keys().upsert({ hash: k.hash, kind: k.kind, group_id: k.groupId, member_id: k.memberId })).error);
    },
    async keys(hash, kind) {
      const { data, error } = await keys().select("group_id, member_id").eq("hash", hash).eq("kind", kind);
      fail(error);
      return data!.map((k): Key => ({ hash, kind, groupId: k.group_id, memberId: k.member_id }));
    },
    async dropKeys(groupId, memberId, kind) {
      const query = keys().delete().eq("group_id", groupId).eq("member_id", memberId);
      fail((await (kind ? query.eq("kind", kind) : query)).error);
    },
  };
}
