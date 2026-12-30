import type { HangoutDraft } from "./types.ts";

const two = (n: number) => String(n).padStart(2, "0");

export const dateKey = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** Local midnight for a date key. (`new Date("2027-01-02")` would be UTC, a day early in Texas.) */
export function fromKey(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
/** Minutes after midnight as "18:30". A full day comes out as "00:00", meaning midnight. */
export const minutesToTime = (min: number) => `${two(Math.floor(min / 60) % 24)}:${two(min % 60)}`;

/** Start and end as real moments, rolling past midnight when needed. */
export function span({ date, start, end }: Pick<HangoutDraft, "date" | "start" | "end">) {
  const day = fromKey(date);
  const at = (time: string, plus = 0) => {
    const [h, m] = time.split(":").map(Number);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate() + plus, h!, m!);
  };
  return { start: at(start), end: at(end, end <= start ? 1 : 0) };
}

export function clock(time: string) {
  const [h, m] = time.split(":").map(Number);
  const hour = h! % 12 || 12;
  return `${hour}${m ? `:${two(m)}` : ""} ${h! < 12 ? "AM" : "PM"}`;
}

export const timeRange = (start: string, end: string) => `${clock(start)} – ${end === "00:00" ? "midnight" : clock(end)}`;

/** The weeks that cover a month, Sunday first, including the days that spill over at each end. */
export function monthGrid(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Math.ceil((first.getDay() + days) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => addDays(first, i - first.getDay()));
}

export function dayName(key: string, now = new Date()) {
  if (key === dateKey(now)) return "Today";
  if (key === dateKey(addDays(now, 1))) return "Tomorrow";
  return fromKey(key).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}
