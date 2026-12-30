// The rules for busy times, the counterpart to hangouts.ts. People only ever change their own.
import { RuleError } from "./hangouts.ts";
import type { BusyTime, Member } from "./types.ts";

export type BusyDraft = Omit<BusyTime, "id" | "off">;

/** Adds a busy time, or replaces the one with this id. */
export function saveBusy(me: Member, id: string, draft: BusyDraft): Member {
  if (!draft.start || !draft.end) throw new RuleError("Pick a start time and an end time.");
  if (draft.start === draft.end) throw new RuleError("The start and end times are the same.");
  if (!draft.days.length && !draft.date) throw new RuleError("Pick at least one day.");
  const old = me.busy.find((b) => b.id === id);
  const next: BusyTime = { ...draft, id, label: draft.label.trim() || "Busy", date: draft.days.length ? undefined : draft.date, off: old?.off ?? [] };
  return { ...me, busy: old ? me.busy.map((b) => (b.id === id ? next : b)) : [...me.busy, next] };
}

export const deleteBusy = (me: Member, id: string): Member => ({ ...me, busy: me.busy.filter((b) => b.id !== id) });

/** Takes one date off a repeating busy time, or puts it back. */
export const setOff = (me: Member, id: string, date: string, off: boolean): Member => ({
  ...me,
  busy: me.busy.map((b) => (b.id === id ? { ...b, off: off ? [...new Set([...b.off, date])] : b.off.filter((d) => d !== date) } : b)),
});

const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Mon–Fri", "Every day" or "Tue, Thu" */
export function daysLabel(days: number[]) {
  const sorted = days.toSorted((a, b) => ((a + 6) % 7) - ((b + 6) % 7)); // Monday first
  if (sorted.length === 7) return "Every day";
  if (sorted.length > 2 && sorted.every((d, i) => i === 0 || (d + 6) % 7 === ((sorted[i - 1]! + 6) % 7) + 1)) return `${SHORT[sorted[0]!]}–${SHORT[sorted.at(-1)!]}`;
  return sorted.map((d) => SHORT[d]).join(", ");
}
