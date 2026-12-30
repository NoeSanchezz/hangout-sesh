"use client";
// What the screens read and change. Shared groups live on the server, with a copy kept here so the
// app opens right away. The sample group, and groups from the trial version, stay on this device.
import { useSyncExternalStore } from "react";
import * as busyRules from "./busy.ts";
import { api, ApiError } from "./client.ts";
import * as rules from "./hangouts.ts";
import { upgradeGroup } from "./migrate.ts";
import { sampleGroup } from "./sample.ts";
import { span } from "./time.ts";
import { toast } from "./toast.ts";
import type { Answer, Group, HangoutDraft, Member } from "./types.ts";
import * as wheel from "./wheel.ts";

type State = { groups: Group[]; activeId: string | null };

const KEY = "hangout-sesh:v1";
const EMPTY: State = { groups: [], activeId: null };
const CHECK_MS = 5000;
let state: State | null = null;
const listeners = new Set<() => void>();

function read(): State {
  if (state) return state;
  try {
    const saved = (JSON.parse(localStorage.getItem(KEY) ?? "null") as State | null) ?? EMPTY;
    state = { ...saved, groups: saved.groups.map(upgradeGroup) };
  } catch {
    state = EMPTY;
  }
  return state;
}

function write(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private browsing can refuse storage; the app still works until the tab closes.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  // Keep two open tabs in step.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    state = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** null until the browser's saved data has been read. */
export const useStore = () => useSyncExternalStore(subscribe, read, () => null);

// crypto.randomUUID is missing when a phone opens the dev server over plain http.
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");

export const isShared = (g: Group) => g.invite !== undefined;
const find = (id: string | null) => read().groups.find((g) => g.id === id);
const replace = (group: Group) => write({ ...read(), groups: read().groups.map((g) => (g.id === group.id ? group : g)) });
const drop = (id: string) => write({ groups: read().groups.filter((g) => g.id !== id), activeId: read().activeId === id ? null : read().activeId });

/** Adds a group, or updates the copy that's here, and opens it. */
export const openGroup = (group: Group) => write({ groups: [...read().groups.filter((g) => g.id !== group.id), group], activeId: group.id });
export const switchGroup = (id: string | null) => write({ ...read(), activeId: id });
export const openSample = () => openGroup(sampleGroup(newId()));
/** Only for groups on this device. */
export const viewAs = (id: string) => replace({ ...find(read().activeId)!, meId: id });

/** For taps with nowhere of their own to show an error. */
export async function attempt(work: Promise<unknown>) {
  try {
    await work;
    return true;
  } catch (e) {
    if (!(e instanceof rules.RuleError)) throw e;
    toast(e.message);
    return false;
  }
}

// ---------- changes ----------

// Requests go one at a time, in the order they were tapped.
let queue: Promise<unknown> = Promise.resolve();
let pending = 0;
/** The last copy the server confirmed, to go back to when a change doesn't save. */
const confirmed = new Map<string, Group>();

/**
 * Shows a change right away, then saves it. `rule` throws a RuleError if it isn't allowed;
 * `request` says how to save it, given the group with the change made.
 */
async function change(rule: (g: Group) => Group, request: (next: Group) => [method: string, path: string, body?: unknown], groupId = read().activeId) {
  const group = find(groupId);
  if (!group) return;
  const next = rule(group);
  if (isShared(group) && !pending) confirmed.set(group.id, group);
  replace(next);
  if (isShared(group)) await send(group.id, request(next));
}

async function send(groupId: string, [method, path, body]: [string, string, unknown?]) {
  pending++;
  const call = queue.then(() => api<Group>(method, `/groups/${groupId}${path}`, body));
  queue = call.catch(() => {});
  try {
    confirmed.set(groupId, await call);
  } finally {
    // With more changes on the way, leave the screen alone until the last one is in.
    if (--pending === 0) for (const [id, g] of confirmed) if (find(id)) replace(g);
    if (pending === 0) confirmed.clear();
  }
}

export function createHangout(draft: HangoutDraft) {
  const id = newId();
  return change((g) => rules.createHangout(g, g.meId, id, draft), () => ["POST", "/hangouts", { ...draft, id }]);
}
export const updateHangout = (id: string, { kind, title, date, start, end, place }: HangoutDraft) => {
  const draft = { kind, title, date, start, end, place };
  return change((g) => rules.updateHangout(g, g.meId, id, draft), () => ["PATCH", `/hangouts/${id}`, draft]);
};
export async function deleteHangout(id: string) {
  const group = find(read().activeId);
  const gone = group?.hangouts.find((h) => h.id === id);
  await change((g) => rules.deleteHangout(g, g.meId, id), () => ["DELETE", `/hangouts/${id}`]);
  if (group && gone) toast(`Deleted ${gone.title}`, () => void attempt(change((g) => rules.restoreHangout(g, gone.createdBy, gone), () => ["POST", `/hangouts/${id}/restore`], group.id)));
}
export const answerHangout = (id: string, answer: Answer) => change((g) => rules.answerHangout(g, g.meId, id, answer), () => ["PUT", `/hangouts/${id}/rsvp`, { answer }]);

export function addPlace(hangoutId: string, name: string) {
  const id = newId();
  return change((g) => wheel.addPlace(g, g.meId, hangoutId, id, name), () => ["POST", `/hangouts/${hangoutId}/places`, { id, name }]);
}
export const removePlace = (hangoutId: string, id: string) => change((g) => wheel.removePlace(g, g.meId, hangoutId, id), () => ["DELETE", `/hangouts/${hangoutId}/places/${id}`]);
export async function spinWheel(hangoutId: string) {
  const group = find(read().activeId);
  if (!group) return;
  // In a shared group the server picks, so nobody can fix the result.
  if (isShared(group)) await send(group.id, ["POST", `/hangouts/${hangoutId}/spin`]);
  else replace(wheel.spin(group, group.meId, hangoutId, newId(), (n) => Math.floor((crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32) * n)));
}

const meIn = (g: Group) => g.members.find((m) => m.id === g.meId)!;
const editMe = (g: Group, update: (me: Member) => Member): Group => ({ ...g, members: g.members.map((m) => (m.id === g.meId ? update(m) : m)) });
/** Sends one busy time as it now stands. */
const putBusy = (id: string) => (next: Group): [string, string, unknown] => ["PUT", `/busy/${id}`, meIn(next).busy.find((b) => b.id === id)];

export function saveBusy(id: string | undefined, draft: busyRules.BusyDraft) {
  const busyId = id ?? newId();
  return change((g) => editMe(g, (m) => busyRules.saveBusy(m, busyId, draft)), putBusy(busyId));
}
export const setOff = (id: string, date: string, off: boolean) => change((g) => editMe(g, (m) => busyRules.setOff(m, id, date, off)), putBusy(id));
export async function deleteBusy(id: string) {
  const group = find(read().activeId);
  const gone = group && meIn(group).busy.find((b) => b.id === id);
  await change((g) => editMe(g, (m) => busyRules.deleteBusy(m, id)), () => ["DELETE", `/busy/${id}`]);
  if (group && gone) {
    const back = (m: Member) => (m.id !== group.meId || m.busy.some((b) => b.id === id) ? m : { ...m, busy: [...m.busy, gone] });
    toast(`Deleted ${gone.label}`, () => void attempt(change((g) => ({ ...g, members: g.members.map(back) }), () => ["PUT", `/busy/${id}`, gone], group.id)));
  }
}

// ---------- groups ----------

export const createGroup = async (name: string, me: string) => openGroup(await api<Group>("POST", "/groups", { name, me }));

/** Turns a group from the trial version into a shared one, with your schedule and your upcoming hangouts. */
export async function shareGroup(old: Group) {
  const me = meIn(old);
  const made = await api<Group>("POST", "/groups", { name: old.name, me: me.name });
  const path = `/groups/${made.id}`;
  try {
    for (const b of me.busy) await api("PUT", `${path}/busy/${newId()}`, b);
    for (const h of old.hangouts.filter((h) => h.createdBy === me.id && span(h).end > new Date())) {
      const id = newId();
      await api("POST", `${path}/hangouts`, { ...h, id });
      for (const p of h.wheel?.places ?? []) await api("POST", `${path}/hangouts/${id}/places`, { id: newId(), name: p.name });
    }
    const group = await api<Group>("GET", path);
    drop(old.id);
    openGroup(group);
  } catch (e) {
    await api("DELETE", path).catch(() => {}); // don't leave half a group behind
    throw e;
  }
}

export const removeMember = async (g: Group, memberId: string) => replace(await api<Group>("DELETE", `/groups/${g.id}/members/${memberId}`));
export const resetInvite = async (g: Group) => replace(await api<Group>("POST", `/groups/${g.id}/invite`));
export async function leaveGroup(g: Group) {
  if (isShared(g)) await api("DELETE", g.ownerId === g.meId ? `/groups/${g.id}` : `/groups/${g.id}/members/${g.meId}`);
  drop(g.id);
}
export const privateLink = async (g: Group) => `${location.origin}/back#${(await api<{ code: string }>("POST", `/groups/${g.id}/link`)).code}`;
export const inviteLink = (g: Group) => (g.invite ? `${location.origin}/join/${g.invite}` : undefined);

// ---------- staying up to date ----------

async function refresh(id: string) {
  const here = find(id);
  if (!here || pending) return;
  try {
    const group = await api<Group | undefined>("GET", `/groups/${id}?v=${here.version}`);
    if (group && !pending && find(id) && group.version! > (find(id)!.version ?? 0)) replace(group);
  } catch (e) {
    // Offline is fine: the saved copy stays up and the next check tries again.
    if (!(e instanceof ApiError) || e.status !== 404 || !find(id)) return;
    drop(id);
    toast(`You’re not in ${here.name} on this device anymore.`);
  }
}

/** Checks for friends' changes every few seconds while the app is on screen. Returns how to stop. */
export function watchGroup(id: string) {
  const check = () => void (document.visibilityState === "visible" && refresh(id));
  check();
  const timer = setInterval(check, CHECK_MS);
  document.addEventListener("visibilitychange", check);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", check);
  };
}

/** Finds groups this device belongs to that aren't in the saved copy, like after the browser clears it. */
export async function findGroups() {
  try {
    for (const { id } of await api<{ id: string }[]>("GET", "/groups")) {
      if (find(id)) continue;
      const group = await api<Group>("GET", `/groups/${id}`);
      if (!find(id)) write({ ...read(), groups: [...read().groups, group] });
    }
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
  }
}

