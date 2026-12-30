import assert from "node:assert/strict";
import { test } from "node:test";
import type { Group } from "../types.ts";
import { handle } from "./api.ts";
import { memoryDb, type Db } from "./db.ts";

const hex = (n: number) => n.toString(16).padStart(24, "0");
const plan = { kind: "food", title: "Tacos", date: "2099-01-08", start: "19:00", end: "21:00", place: "" };
const shift = { label: "Work", start: "09:00", end: "17:00", days: [1, 2], off: [] };

/** One phone: remembers its cookie, like a browser. */
function phone(db: Db) {
  let cookie = "";
  const send = async (method: string, path: string, body?: unknown, headers: Record<string, string> = { "content-type": "application/json" }) => {
    const res = await handle(new Request(`https://x.test/api${path}`, { method, headers: { ...headers, cookie }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) }), db);
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined, setCookie: res.headers.get("set-cookie") };
  };
  return { send, ok: async (...a: Parameters<typeof send>) => { const r = await send(...a); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; } };
}

async function crew() {
  const db = memoryDb();
  const [noe, maya, stranger] = [phone(db), phone(db), phone(db)];
  const made: Group = await noe.ok("POST", "/groups", { name: "Crew", me: "Noe" });
  const joined: Group = await maya.ok("POST", `/join/${made.invite}`, { name: "Maya" });
  return { db, noe, maya, stranger, g: `/groups/${made.id}`, made, joined };
}

test("friends join by link, share a group, and see each other's changes", async () => {
  const { noe, maya, g, made, joined } = await crew();
  assert.deepEqual(joined.members.map((m) => m.name), ["Noe", "Maya"]);
  assert.notEqual(joined.meId, made.meId);
  await noe.ok("POST", `${g}/hangouts`, { ...plan, id: hex(1) });
  await maya.ok("PUT", `${g}/hangouts/${hex(1)}/rsvp`, { answer: "in" });
  const seen: Group = await noe.ok("GET", g);
  assert.deepEqual(seen.hangouts[0]!.answers, { [made.meId]: "in", [joined.meId]: "in" });
  assert.equal((await noe.send("GET", `${g}?v=${seen.version}`)).status, 204);
  assert.deepEqual(await maya.ok("GET", "/groups"), [{ id: made.id, name: "Crew", people: 2 }]);
  // opening the invite again doesn't make a second Maya
  assert.equal((await maya.ok("GET", `/join/${made.invite}`)).already, true);
  assert.equal((await maya.ok("POST", `/join/${made.invite}`, { name: "Maya 2" })).members.length, 2);
});

test("strangers can't see or change anything", async () => {
  const { noe, stranger, g, made } = await crew();
  await noe.ok("POST", `${g}/hangouts`, { ...plan, id: hex(1) });
  for (const [m, p, b] of [["GET", g], ["POST", `${g}/hangouts`, { ...plan, id: hex(2) }], ["DELETE", `${g}/hangouts/${hex(1)}`], ["POST", `${g}/link`], ["POST", `${g}/invite`], ["DELETE", `${g}/members/${made.meId}`], ["GET", "/join/nope"], ["POST", "/back", { code: "nope", confirm: true }]] as const)
    assert.equal((await stranger.send(m, p, b)).status, 404, `${m} ${p}`);
  assert.deepEqual(await stranger.ok("GET", "/groups"), []);
});

test("friends can't edit each other's hangouts, and never receive busy labels", async () => {
  const { noe, maya, g } = await crew();
  await noe.ok("POST", `${g}/hangouts`, { ...plan, id: hex(1) });
  assert.equal((await maya.send("PATCH", `${g}/hangouts/${hex(1)}`, plan)).status, 400);
  assert.equal((await maya.send("DELETE", `${g}/hangouts/${hex(1)}`)).status, 400);
  const mine: Group = await noe.ok("PUT", `${g}/busy/${hex(5)}`, shift);
  assert.equal(mine.members[0]!.busy[0]!.label, "Work");
  const res = await maya.send("GET", g);
  assert.ok(!JSON.stringify(res.body).includes("Work"));
  assert.equal(res.body.members[0].busy[0].start, "09:00");
  // the same id from someone else only ever touches their own list
  const hers: Group = await maya.ok("DELETE", `${g}/busy/${hex(5)}`);
  assert.equal(hers.members[0]!.busy.length, 1);
  assert.ok(!JSON.stringify(await maya.ok("GET", g)).includes("trash"));
});

test("a private link signs in a new phone, and only the newest one works", async () => {
  const { db, maya, g, joined } = await crew();
  const old = (await maya.ok("POST", `${g}/link`)).code;
  const { code } = await maya.ok("POST", `${g}/link`);
  const fresh = phone(db);
  assert.equal((await fresh.send("POST", "/back", { code: old, confirm: true })).status, 404);
  assert.equal((await fresh.ok("POST", "/back", { code, confirm: false })).name, "Maya");
  assert.equal((await fresh.send("GET", g)).status, 404); // looking isn't signing in
  await fresh.ok("POST", "/back", { code, confirm: true });
  assert.equal((await fresh.ok("GET", g)).meId, joined.meId);
  assert.equal((await maya.send("GET", g)).status, 200);
});

test("the owner can remove someone and reset the link", async () => {
  const { db, noe, maya, g, made, joined } = await crew();
  await maya.ok("POST", `${g}/hangouts`, { ...plan, id: hex(1) });
  assert.equal((await maya.send("POST", `${g}/invite`)).status, 403);
  assert.equal((await maya.send("DELETE", `${g}/members/${made.meId}`)).status, 403);
  const reset: Group = await noe.ok("POST", `${g}/invite`);
  assert.notEqual(reset.invite, made.invite);
  assert.equal((await phone(db).send("POST", `/join/${made.invite}`, { name: "Dre" })).status, 404);
  const { code } = await maya.ok("POST", `${g}/link`);
  const after: Group = await noe.ok("DELETE", `${g}/members/${joined.meId}`);
  assert.deepEqual([after.members.length, after.hangouts[0]!.createdBy, after.hangouts[0]!.answers], [1, made.meId, {}]);
  assert.equal((await maya.send("GET", g)).status, 404);
  assert.equal((await maya.send("POST", "/back", { code, confirm: true })).status, 404);
  assert.equal((await noe.send("DELETE", `${g}/members/${made.meId}`)).status, 400);
});

test("everyone saving at once loses nothing", async () => {
  const { noe, maya, g } = await crew();
  await noe.ok("POST", `${g}/hangouts`, { ...plan, id: hex(1) });
  await Promise.all([0, 1, 2, 3].map((i) => (i % 2 ? noe : maya).ok("POST", `${g}/hangouts/${hex(1)}/places`, { id: hex(10 + i), name: `Place ${i}` })));
  const spun: Group = await maya.ok("POST", `${g}/hangouts/${hex(1)}/spin`);
  assert.equal(spun.hangouts[0]!.wheel!.places.length, 4);
  assert.ok(spun.hangouts[0]!.wheel!.places.some((p) => p.id === spun.hangouts[0]!.wheel!.result!.placeId));
});

test("deleting can be undone, with the original answers", async () => {
  const { noe, maya, g, joined } = await crew();
  await noe.ok("POST", `${g}/hangouts`, { ...plan, id: hex(1) });
  await maya.ok("PUT", `${g}/hangouts/${hex(1)}/rsvp`, { answer: "maybe" });
  assert.equal((await noe.ok("DELETE", `${g}/hangouts/${hex(1)}`)).hangouts.length, 0);
  assert.equal((await maya.send("POST", `${g}/hangouts/${hex(1)}/restore`)).status, 400);
  assert.equal((await noe.ok("POST", `${g}/hangouts/${hex(1)}/restore`)).hangouts[0].answers[joined.meId], "maybe");
});

test("only the owner can delete the group, and then it's gone for everyone", async () => {
  const { noe, maya, g, made } = await crew();
  assert.equal((await maya.send("DELETE", g)).status, 403);
  await noe.ok("DELETE", g);
  for (const p of [noe, maya]) assert.equal((await p.send("GET", g)).status, 404);
  assert.equal((await maya.send("GET", `/join/${made.invite}`)).status, 404);
});

test("bad input is refused", async () => {
  const { noe, db, g, made } = await crew();
  const post = (b: unknown) => noe.send("POST", `${g}/hangouts`, b);
  for (const bad of [{}, { ...plan, id: "x" }, { ...plan, id: hex(1), start: "25:00" }, { ...plan, id: hex(1), kind: "<b>" }, { ...plan, id: hex(1), title: "x".repeat(61) }, { ...plan, id: hex(1), date: "2001-01-01" }])
    assert.equal((await post(bad)).status, 400);
  assert.equal((await post({ ...plan, id: hex(1), place: "x".repeat(20_000) })).status, 413);
  assert.equal((await noe.send("POST", `${g}/hangouts`, plan, { "content-type": "text/plain" })).status, 415);
  const saved: Group = await noe.ok("POST", `${g}/hangouts`, { ...plan, id: hex(1), createdBy: "someone", answers: { x: "in" } });
  assert.deepEqual([saved.hangouts[0]!.createdBy, saved.hangouts[0]!.answers], [made.meId, { [made.meId]: "in" }]);
  assert.equal((await post({ ...plan, id: hex(1) })).status, 409);
  assert.match((await phone(db).send("POST", `/join/${made.invite}`, { name: "noe" })).body.error, /already/);
});

test("the cookie can't be read by scripts and only travels over https", async () => {
  const { setCookie } = await phone(memoryDb()).send("POST", "/groups", { name: "A", me: "B" });
  for (const part of ["HttpOnly", "SameSite=Lax", "Secure"]) assert.ok(setCookie!.includes(part));
});
