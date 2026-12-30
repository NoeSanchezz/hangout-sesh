// The rules for hangouts. Each function maps to one future API route, so the shared
// version can run these same checks on the server.
import { span } from "./time.ts";
import type { Answer, Group, Hangout, HangoutDraft } from "./types.ts";

export class RuleError extends Error {}

function check(draft: HangoutDraft, now: Date): HangoutDraft {
  const { kind, title, date, start, end, place } = draft; // nothing else may ride along
  const clean = { kind, title: title.trim(), date, start, end, place: place.trim() };
  if (!clean.title) throw new RuleError("Give the hangout a name.");
  if (!clean.date || !clean.start || !clean.end) throw new RuleError("Pick a day, a start time and an end time.");
  if (clean.start === clean.end) throw new RuleError("The start and end times are the same.");
  if (span(clean).end <= now) throw new RuleError("That time has already passed.");
  return clean;
}

function own(group: Group, id: string, actor: string): Hangout {
  const hangout = group.hangouts.find((h) => h.id === id);
  if (!hangout) throw new RuleError("That hangout was deleted.");
  if (hangout.createdBy !== actor) throw new RuleError("Only the person who made this hangout can change it.");
  return hangout;
}

/** POST /groups/:id/hangouts */
export function createHangout(group: Group, actor: string, id: string, draft: HangoutDraft, now = new Date()): Group {
  const hangout: Hangout = { ...check(draft, now), id, createdBy: actor, answers: { [actor]: "in" } };
  return { ...group, hangouts: [...group.hangouts, hangout] };
}

/** PATCH /hangouts/:id. A new time clears everyone's answers but the creator's. */
export function updateHangout(group: Group, actor: string, id: string, draft: HangoutDraft, now = new Date()): Group {
  const old = own(group, id, actor);
  const next = check(draft, now);
  const moved = old.date !== next.date || old.start !== next.start || old.end !== next.end;
  const answers: Hangout["answers"] = moved ? { [actor]: "in" } : old.answers;
  return { ...group, hangouts: group.hangouts.map((h) => (h.id === id ? { ...old, ...next, answers } : h)) };
}

/** DELETE /hangouts/:id */
export function deleteHangout(group: Group, actor: string, id: string): Group {
  own(group, id, actor);
  return { ...group, hangouts: group.hangouts.filter((h) => h.id !== id) };
}

/** Undoes a delete, answers and all. */
export function restoreHangout(group: Group, actor: string, hangout: Hangout): Group {
  if (hangout.createdBy !== actor) throw new RuleError("Only the person who made this hangout can bring it back.");
  return group.hangouts.some((h) => h.id === hangout.id) ? group : { ...group, hangouts: [...group.hangouts, hangout] };
}

/** PUT /hangouts/:id/rsvp */
export function answerHangout(group: Group, actor: string, id: string, answer: Answer): Group {
  if (!group.hangouts.some((h) => h.id === id)) throw new RuleError("That hangout was deleted.");
  return { ...group, hangouts: group.hangouts.map((h) => (h.id === id ? { ...h, answers: { ...h.answers, [actor]: answer } } : h)) };
}
