import { span } from "./time.ts";
import type { Hangout } from "./types.ts";

/** "20270102T183000Z": an exact moment, so it lands correctly in any time zone. */
const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");

export function googleUrl(h: Hangout) {
  const { start, end } = span(h);
  const params = new URLSearchParams({ action: "TEMPLATE", text: h.title, dates: `${stamp(start)}/${stamp(end)}`, location: h.place });
  return `https://calendar.google.com/calendar/render?${params}`;
}

const escape = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");

/** An .ics file, for Apple Calendar and everything else. */
export function icsFile(h: Hangout, now = new Date()) {
  const { start, end } = span(h);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Hangout Sesh//EN",
    "BEGIN:VEVENT",
    `UID:${h.id}@hangout-sesh`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escape(h.title)}`,
    ...(h.place ? [`LOCATION:${escape(h.place)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
