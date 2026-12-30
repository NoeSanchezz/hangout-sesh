import { addDays, dateKey } from "./time.ts";
import type { BusyTime, Group, Member } from "./types.ts";

const weekly = (label: string, days: number[], start: string, end: string): BusyTime => ({ id: `${label}-${days.join("")}-${start}`, label, days, start, end, off: [] });
const person = (id: string, name: string, ...busy: BusyTime[]): Member => ({ id, name, busy });
const WEEKDAYS = [1, 2, 3, 4, 5];

/** Made-up friends with clashing schedules, so there's something to try right away. */
export function sampleGroup(id: string, now = new Date()): Group {
  const toSaturday = (6 - now.getDay() + 7) % 7 || 7;
  const saturday = dateKey(addDays(now, toSaturday));
  const later = dateKey(addDays(now, toSaturday + 4));
  const place = (name: string, i: number) => ({ id: `place-${i}`, name, addedBy: ["you", "sofia", "theo", "dre"][i]! });
  return {
    id,
    name: "Weekend crew",
    meId: "you",
    members: [
      person("you", "You", weekly("Work", WEEKDAYS, "09:00", "17:00")),
      person("maya", "Maya", weekly("Work", [0, 1, 3, 5], "16:00", "23:00")),
      person("dre", "Dre", weekly("Work", WEEKDAYS, "08:00", "17:00"), weekly("Class", [2, 4], "18:00", "21:00"), weekly("Work", [6], "08:00", "14:00")),
      person("sofia", "Sofia", weekly("Work", [3, 5], "19:00", "07:00")),
      person("theo", "Theo", weekly("Work", WEEKDAYS, "09:00", "18:00"), weekly("Soccer", [1], "19:00", "21:00")),
    ],
    hangouts: [
      { id: "sample-1", kind: "food", title: "Taco night", date: saturday, start: "18:00", end: "21:00", place: "Maya's place", createdBy: "maya", answers: { maya: "in", dre: "in", sofia: "in", theo: "in" } },
      { id: "sample-2", kind: "sports", title: "Pickup basketball", date: later, start: "19:00", end: "21:00", place: "Rec center", createdBy: "you", answers: { you: "in", dre: "in", maya: "out" } },
      { id: "sample-3", kind: "food", title: "Dinner somewhere", date: dateKey(addDays(now, toSaturday + 7)), start: "19:00", end: "21:00", place: "", createdBy: "you", answers: { you: "in", sofia: "in" }, wheel: { places: ["Ramen", "Thai", "Barbecue", "Burgers"].map(place) } },
      { id: "sample-4", kind: "games", title: "Mario Kart night", date: dateKey(addDays(now, toSaturday - 8)), start: "20:00", end: "23:00", place: "Theo's place", createdBy: "theo", answers: { you: "in", theo: "in", dre: "in" } },
    ],
  };
}
