import { kindOf } from "./kinds.ts";
import { addDays, dateKey, fromKey, timeRange } from "./time.ts";
import type { Hangout, HangoutDraft } from "./types.ts";

/** A message for the group chat. Uses the real date, since "tomorrow" goes stale once it's sent. */
export function inviteText(h: Hangout, link?: string) {
  const day = fromKey(h.date).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  return [`${kindOf(h.kind).emoji} ${h.title}`, `${day}, ${timeRange(h.start, h.end)}`, h.place, link ? `You in? ${link}` : "You in?"].filter(Boolean).join("\n");
}

/** The same plan on the next matching weekday, starting from tomorrow. */
export function again({ kind, title, date, start, end, place }: Hangout, now = new Date()): HangoutDraft {
  const tomorrow = addDays(now, 1);
  const wait = (fromKey(date).getDay() - tomorrow.getDay() + 7) % 7;
  return { kind, title, start, end, place, date: dateKey(addDays(tomorrow, wait)) };
}
