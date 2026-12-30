import { addDays, dateKey, fromKey, minutesToTime, toMinutes } from "./time.ts";
import type { BusyTime, Group, HangoutDraft, Member } from "./types.ts";

const DAY = 24 * 60;
/** Hangouts are suggested between 8 AM and midnight, in half-hour steps, for at least 2 hours. */
const OPEN = 8 * 60;
const STEP = 30;
const SHORTEST = 120;

/** Whether a busy time starts on this date (ignoring days off when `includeOff` is set). */
export function startsOn(b: BusyTime, date: string, includeOff = false) {
  if (!b.days.length) return b.date === date;
  return b.days.includes(fromKey(date).getDay()) && (includeOff || !b.off.includes(date));
}

type Range = [from: number, to: number];

/** The part of a start–end pair that lands on `date`, given whether it starts then or the night before. */
function ranges(item: { start: string; end: string }, today: boolean, yesterday: boolean): Range[] {
  const from = toMinutes(item.start);
  const to = toMinutes(item.end);
  const overnight = to <= from;
  return [...(today ? [[from, overnight ? DAY : to] as Range] : []), ...(yesterday && overnight ? [[0, to] as Range] : [])];
}

/** Everything keeping someone from a hangout that day: their busy times, plus hangouts they said yes to. */
function taken(group: Group, member: Member, date: string): Range[] {
  const before = dateKey(addDays(fromKey(date), -1));
  return [
    ...member.busy.flatMap((b) => ranges(b, startsOn(b, date), startsOn(b, before))),
    ...group.hangouts.filter((h) => h.answers[member.id] === "in").flatMap((h) => ranges(h, h.date === date, h.date === before)),
  ];
}

/** Someone who hasn't added anything yet. They count as free, so the app has to say so. */
export const hasNoSchedule = (m: Member) => !m.busy.length;

export type Slot = { date: string; start: string; end: string; free: Member[]; busy: Member[] };

/** The window on one day when the most people are free (at least two), longest first. */
export function bestOnDay(group: Group, date: string, now = new Date()): Slot | undefined {
  const today = dateKey(now);
  if (date < today) return;
  const calendars = group.members.map((m) => ({ m, taken: taken(group, m, date) }));
  const steps: { at: number; free: Member[] }[] = [];
  for (let at = OPEN; at < DAY; at += STEP) {
    if (date === today && at < now.getHours() * 60 + now.getMinutes()) continue;
    steps.push({ at, free: calendars.filter((c) => c.taken.every(([from, to]) => at + STEP <= from || at >= to)).map((c) => c.m) });
  }

  // Each distinct set of free people is a crew; find the longest stretch that whole crew can make.
  const crews = new Map(steps.filter((s) => s.free.length >= 2).map((s) => [s.free.map((m) => m.id).join(), s.free]));
  let best: { from: number; to: number; free: Member[] } | undefined;
  for (const crew of crews.values()) {
    let from: number | undefined;
    for (const { at, free } of [...steps, { at: DAY, free: [] as Member[] }]) {
      if (crew.every((m) => free.includes(m))) from ??= at;
      else if (from !== undefined) {
        const better = !best || crew.length > best.free.length || (crew.length === best.free.length && at - from > best.to - best.from);
        if (at - from >= SHORTEST && better) best = { from, to: at, free: crew };
        from = undefined;
      }
    }
  }
  if (!best) return;
  const { from, to, free } = best;
  return { date, start: minutesToTime(from), end: minutesToTime(to), free, busy: group.members.filter((m) => !free.includes(m)) };
}

const closeOf = (slot: Pick<Slot, "end">) => toMinutes(slot.end) || DAY;
const SIX = 18 * 60;
const NINE = 21 * 60;

/** How good a window is for hanging out, when the same number of people are free. */
function appeal(slot: Slot) {
  const day = fromKey(slot.date).getDay();
  const start = toMinutes(slot.start);
  const end = closeOf(slot);
  const weekend = day === 6 || (day === 0 && start < NINE) || (day === 5 && end > 17 * 60);
  return (weekend ? 2 : 0) + (start <= SIX && end >= NINE ? 1 : 0) - (start >= NINE ? 1 : 0);
}

/**
 * The best time on each of the next two weeks' days: most people first, then the times friends
 * actually hang out (weekends and evenings), then soonest.
 */
export function bestTimes(group: Group, now = new Date(), days = 14): Slot[] {
  return Array.from({ length: days }, (_, i) => bestOnDay(group, dateKey(addDays(now, i)), now))
    .filter((s) => s !== undefined)
    .sort((a, b) => b.free.length - a.free.length || appeal(b) - appeal(a) || a.date.localeCompare(b.date));
}

/** A normal-length plan inside a free window: up to 3 hours, starting at 6 PM when that fits. */
export function suggestTime(slot: Pick<Slot, "date" | "start" | "end">): Pick<HangoutDraft, "date" | "start" | "end"> {
  const open = toMinutes(slot.start);
  const close = closeOf(slot);
  const start = open <= SIX && close >= NINE ? SIX : open;
  return { date: slot.date, start: minutesToTime(start), end: minutesToTime(Math.min(start + 180, close)) };
}
