// The whole API. Every group request is tied to a person by a cookie on their device, then runs
// the same rules the app uses (hangouts.ts, busy.ts, wheel.ts).
import { createHash, randomBytes, randomInt } from "node:crypto";
import { z } from "zod";
import * as busy from "../busy.ts";
import * as rules from "../hangouts.ts";
import { KINDS } from "../kinds.ts";
import type { Group, Member } from "../types.ts";
import * as wheel from "../wheel.ts";
import type { Db, Row, Stored } from "./db.ts";

const COOKIE = "hs_device";
const YEAR = 365 * 24 * 3600;
const KEEP_TRASH_MS = 24 * 3600_000;
const LIMITS = { members: 40, hangouts: 300, busy: 60, body: 16_000 };

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const secret = () => randomBytes(18).toString("base64url");
const newId = () => randomBytes(12).toString("hex");
const hash = (s: string) => createHash("sha256").update(s).digest("hex");

// ---------- what requests may contain ----------

const id = z.string().regex(/^[0-9a-f]{24}$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const date = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);
const personName = z.string().trim().min(1).max(24);
const draft = z.object({ kind: z.enum(KINDS.map((k) => k.id)), title: z.string().max(60), date, start: time, end: time, place: z.string().max(80) });
const busyBody = z.object({
  label: z.string().max(20),
  start: time,
  end: time,
  days: z.array(z.int().min(0).max(6)).max(7).transform((d) => [...new Set(d)]),
  date: date.optional(),
  off: z.array(date).max(200).default([]),
});

// ---------- requests ----------

type Ctx = { db: Db; p: Record<string, string>; body: unknown; device: string | undefined; seen: string | null; setDevice: (d: string) => void };
type Handler = (c: Ctx) => Promise<unknown>;

/** Whose device this is, in this group. Strangers get the same answer as for a group that doesn't exist. */
async function whoami(c: Ctx, groupId: string) {
  const key = c.device && (await c.db.keys(hash(c.device), "device")).find((k) => k.groupId === groupId);
  if (!key) throw new HttpError(404, "You’re not in this group on this device.");
  return key.memberId;
}

/** A group as one member may see it: other people's labels never leave the server. */
function view(row: Row, meId: string): Group {
  const { trash: _, ...group } = row.data;
  return {
    ...group,
    meId,
    invite: row.invite,
    version: row.version,
    members: group.members.map((m) => (m.id === meId ? m : { ...m, busy: m.busy.map((b) => ({ ...b, label: "Busy" })) })),
  };
}

/** Applies a change to the latest copy, trying again if someone else saved first. */
async function save(db: Db, groupId: string, meId: string, change: (g: Stored) => Group): Promise<Group> {
  for (let tries = 0; tries < 6; tries++) {
    const row = await db.get(groupId);
    if (!row?.data.members.some((m) => m.id === meId)) throw new HttpError(404, "You’re not in this group on this device.");
    const next = change(row.data) as Stored; // the rules copy the group, so trash comes along
    next.trash = next.trash.filter((t) => t.at > Date.now() - KEEP_TRASH_MS);
    if (await db.update(groupId, next, row.version)) return view({ ...row, data: next, version: row.version + 1 }, meId);
  }
  throw new HttpError(503, "The group is busy. Try again.");
}

const mine = (change: (g: Stored, me: string, c: Ctx) => Group): Handler => async (c) => {
  const me = await whoami(c, c.p.g!);
  return save(c.db, c.p.g!, me, (g) => change(g, me, c));
};

const editMe = (g: Stored, me: string, update: (m: Member) => Member): Group => ({ ...g, members: g.members.map((m) => (m.id === me ? update(m) : m)) });

function addMember(g: Stored, member: Member): Group {
  if (g.members.length >= LIMITS.members) throw new HttpError(400, "This group is full.");
  if (g.members.some((m) => m.name.toLowerCase() === member.name.toLowerCase())) throw new HttpError(400, `There’s already a ${member.name} in this group. Add your last initial, or use your private link if that’s you.`);
  return { ...g, members: [...g.members, member] };
}

/** Ties this device to a person, giving the device a cookie if it doesn't have one. */
async function remember(c: Ctx, groupId: string, memberId: string) {
  const device = c.device ?? secret();
  await c.db.putKey({ hash: hash(device), kind: "device", groupId, memberId });
  c.setDevice(device);
}

/**
 * The server doesn't know the group's time zone, so "already passed" is only a rough check here.
 * The app does the exact one.
 */
const roughNow = () => new Date(Date.now() - 36 * 3600_000);

const H = "/groups/:g/hangouts/:h";
const ROUTES: [method: string, path: string, run: Handler][] = [
  ["GET", "/groups", async (c) => {
    if (!c.device) return [];
    const rows = await Promise.all((await c.db.keys(hash(c.device), "device")).map((k) => c.db.get(k.groupId)));
    return rows.filter((r) => r !== null).map((r) => ({ id: r.data.id, name: r.data.name, people: r.data.members.length }));
  }],
  ["POST", "/groups", async (c) => {
    const { name, me } = z.object({ name: z.string().trim().min(1).max(40), me: personName }).parse(c.body);
    const member: Member = { id: newId(), name: me, busy: [] };
    const data: Stored = { id: newId(), name, meId: "", ownerId: member.id, members: [member], hangouts: [], trash: [] };
    const invite = secret();
    await c.db.insert(data, invite);
    await remember(c, data.id, member.id);
    return view({ data, version: 1, invite }, member.id);
  }],
  ["GET", "/groups/:g", async (c) => {
    const me = await whoami(c, c.p.g!);
    const row = await c.db.get(c.p.g!);
    if (!row?.data.members.some((m) => m.id === me)) throw new HttpError(404, "You’re not in this group on this device.");
    return c.seen === String(row.version) ? undefined : view(row, me);
  }],

  ["DELETE", "/groups/:g", async (c) => {
    const me = await whoami(c, c.p.g!);
    if ((await c.db.get(c.p.g!))?.data.ownerId !== me) throw new HttpError(403, "Only the person who started the group can delete it.");
    await c.db.remove(c.p.g!);
    return { deleted: true };
  }],

  ["POST", "/groups/:g/hangouts", mine((g, me, c) => {
    const { id: hid, ...d } = draft.extend({ id }).parse(c.body);
    if (g.hangouts.length >= LIMITS.hangouts) throw new HttpError(400, "This group has too many hangouts. Delete some old ones.");
    if ([...g.hangouts, ...g.trash.map((t) => t.hangout)].some((h) => h.id === hid)) throw new HttpError(409, "That hangout is already saved.");
    return rules.createHangout(g, me, hid, d, roughNow());
  })],
  ["PATCH", H, mine((g, me, c) => rules.updateHangout(g, me, c.p.h!, draft.parse(c.body), roughNow()))],
  ["DELETE", H, mine((g, me, c) => {
    const gone = g.hangouts.find((h) => h.id === c.p.h);
    return { ...rules.deleteHangout(g, me, c.p.h!), trash: [...g.trash, { hangout: gone!, at: Date.now() }] } as Stored;
  })],
  ["POST", `${H}/restore`, mine((g, me, c) => {
    const found = g.trash.find((t) => t.hangout.id === c.p.h);
    if (!found) throw new HttpError(404, "That hangout can’t be brought back.");
    return { ...rules.restoreHangout(g, me, found.hangout), trash: g.trash.filter((t) => t !== found) } as Stored;
  })],
  ["PUT", `${H}/rsvp`, mine((g, me, c) => rules.answerHangout(g, me, c.p.h!, z.object({ answer: z.enum(["in", "maybe", "out"]) }).parse(c.body).answer))],
  ["POST", `${H}/places`, mine((g, me, c) => {
    const place = z.object({ id, name: z.string().max(30) }).parse(c.body);
    return wheel.addPlace(g, me, c.p.h!, place.id, place.name);
  })],
  ["DELETE", `${H}/places/:x`, mine((g, me, c) => wheel.removePlace(g, me, c.p.h!, c.p.x!))],
  ["POST", `${H}/spin`, mine((g, me, c) => wheel.spin(g, me, c.p.h!, newId(), randomInt))],

  ["PUT", "/groups/:g/busy/:x", mine((g, me, c) => {
    const { off, ...d } = busyBody.parse(c.body);
    const bid = id.parse(c.p.x);
    return editMe(g, me, (m) => {
      const next = busy.saveBusy(m, bid, d);
      if (next.busy.length > LIMITS.busy) throw new HttpError(400, "That’s a lot of busy times. Delete some old ones first.");
      return { ...next, busy: next.busy.map((b) => (b.id === bid ? { ...b, off } : b)) };
    });
  })],
  ["DELETE", "/groups/:g/busy/:x", mine((g, me, c) => editMe(g, me, (m) => busy.deleteBusy(m, c.p.x!)))],

  ["DELETE", "/groups/:g/members/:x", async (c) => {
    const me = await whoami(c, c.p.g!);
    const out = c.p.x!;
    const row = await c.db.get(c.p.g!);
    if (row && me !== out && me !== row.data.ownerId) throw new HttpError(403, "Only the person who started the group can remove someone.");
    if (row?.data.ownerId === out) throw new HttpError(400, "The person who started the group can’t leave it.");
    const group = await save(c.db, c.p.g!, me, (g) => ({
      ...g,
      members: g.members.filter((m) => m.id !== out),
      // Their hangouts stay on, in the owner's hands.
      hangouts: g.hangouts.map((h) => ({ ...h, createdBy: h.createdBy === out ? g.ownerId! : h.createdBy, answers: Object.fromEntries(Object.entries(h.answers).filter(([who]) => who !== out)) })),
    }));
    await c.db.dropKeys(c.p.g!, out);
    return me === out ? { left: true } : group;
  }],
  ["POST", "/groups/:g/invite", async (c) => {
    const me = await whoami(c, c.p.g!);
    if ((await c.db.get(c.p.g!))?.data.ownerId !== me) throw new HttpError(403, "Only the person who started the group can reset the link.");
    await c.db.setInvite(c.p.g!, secret());
    return save(c.db, c.p.g!, me, (g) => ({ ...g })); // a new version, so everyone's app picks up the new link
  }],
  ["POST", "/groups/:g/link", async (c) => {
    const me = await whoami(c, c.p.g!);
    const code = secret();
    await c.db.dropKeys(c.p.g!, me, "link"); // only the newest private link works
    await c.db.putKey({ hash: hash(code), kind: "link", groupId: c.p.g!, memberId: me });
    return { code };
  }],

  ["GET", "/join/:code", async (c) => {
    const row = await c.db.byInvite(c.p.code!);
    if (!row) throw new HttpError(404, "This invite link doesn’t work anymore. Ask for a new one.");
    const already = await whoami(c, row.data.id).then(() => true, () => false);
    return { id: row.data.id, name: row.data.name, people: row.data.members.map((m) => m.name), already };
  }],
  ["POST", "/join/:code", async (c) => {
    const { name } = z.object({ name: personName }).parse(c.body);
    const row = await c.db.byInvite(c.p.code!);
    if (!row) throw new HttpError(404, "This invite link doesn’t work anymore. Ask for a new one.");
    const known = await whoami(c, row.data.id).catch(() => null);
    if (known) return view(row, known);
    const member: Member = { id: newId(), name, busy: [] };
    // Checked as the owner, since the new person isn't in the group until this saves.
    await save(c.db, row.data.id, row.data.ownerId!, (g) => addMember(g, member));
    await remember(c, row.data.id, member.id);
    return view((await c.db.get(row.data.id))!, member.id);
  }],
  // Private links keep their code after a "#", so it only ever travels in the body of this request.
  ["POST", "/back", async (c) => {
    const { code, confirm } = z.object({ code: z.string().max(100), confirm: z.boolean() }).parse(c.body);
    const [key] = await c.db.keys(hash(code), "link");
    const row = key && (await c.db.get(key.groupId));
    const me = row?.data.members.find((m) => m.id === key!.memberId);
    if (!key || !row || !me) throw new HttpError(404, "This private link doesn’t work anymore.");
    if (confirm) await remember(c, key.groupId, me.id);
    return { id: row.data.id, group: row.data.name, name: me.name };
  }],
];

const matchers = ROUTES.map(([method, path, run]) => ({ method, run, re: new RegExp(`^${path.replace(/:(\w+)/g, "(?<$1>[\\w-]+)")}$`) }));

export async function handle(req: Request, db: Db): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "");
  const headers = new Headers({ "Cache-Control": "no-store" });
  const reply = (status: number, body?: unknown) => (body === undefined ? new Response(null, { status, headers }) : Response.json(body, { status, headers }));
  try {
    const found = matchers.flatMap((m) => (m.method === req.method && m.re.exec(path) ? [{ run: m.run, p: { ...m.re.exec(path)!.groups } as Record<string, string> }] : []))[0];
    if (!found) throw new HttpError(404, "Not found.");
    let body: unknown;
    if (req.method !== "GET") {
      // Browsers can't send JSON to another site's API without asking first, which blocks forged requests.
      if (!req.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Send JSON.");
      const text = await req.text();
      if (text.length > LIMITS.body) throw new HttpError(413, "That’s too long.");
      body = text ? JSON.parse(text) : {};
    }
    const device = req.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{20,64})(?:;|$)`))?.[1];
    const https = (req.headers.get("x-forwarded-proto") ?? url.protocol).startsWith("https");
    const setDevice = (d: string) => headers.set("Set-Cookie", `${COOKIE}=${d}; Path=/; Max-Age=${YEAR}; HttpOnly; SameSite=Lax${https ? "; Secure" : ""}`);
    if (device) setDevice(device); // keep active devices signed in
    const out = await found.run({ db, p: found.p, body, device, seen: url.searchParams.get("v"), setDevice });
    return out === undefined ? reply(204) : reply(200, out);
  } catch (e) {
    if (e instanceof HttpError) return reply(e.status, { error: e.message });
    if (e instanceof rules.RuleError) return reply(400, { error: e.message });
    if (e instanceof z.ZodError || e instanceof SyntaxError) return reply(400, { error: "Something in that didn’t look right. Check it and try again." });
    console.error(e);
    return reply(500, { error: "Something went wrong on our end. Try again." });
  }
}
