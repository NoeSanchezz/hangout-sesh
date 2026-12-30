// The meal wheel: anyone in the group can add places and spin. Each function is a future API route.
import { RuleError } from "./hangouts.ts";
import type { Group, Hangout, Wheel } from "./types.ts";

export const MOST_PLACES = 12;
const EMPTY: Wheel = { places: [] };
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function change(group: Group, hangoutId: string, update: (wheel: Wheel, hangout: Hangout) => Wheel): Group {
  if (!group.hangouts.some((h) => h.id === hangoutId)) throw new RuleError("That hangout was deleted.");
  return { ...group, hangouts: group.hangouts.map((h) => (h.id === hangoutId ? { ...h, wheel: update(h.wheel ?? EMPTY, h) } : h)) };
}

/** Changing the places clears the last result, since it came from a different wheel. */
export const addPlace = (group: Group, actor: string, hangoutId: string, id: string, name: string) =>
  change(group, hangoutId, ({ places }) => {
    const clean = name.trim();
    if (!clean) throw new RuleError("Type the name of a place.");
    if (places.some((p) => same(p.name, clean))) throw new RuleError(`${clean} is already on the wheel.`);
    if (places.length >= MOST_PLACES) throw new RuleError(`The wheel holds ${MOST_PLACES} places. Remove one first.`);
    return { places: [...places, { id, name: clean, addedBy: actor }] };
  });

export const removePlace = (group: Group, actor: string, hangoutId: string, id: string) =>
  change(group, hangoutId, ({ places }, h) => {
    const place = places.find((p) => p.id === id);
    if (place && place.addedBy !== actor && h.createdBy !== actor) throw new RuleError("Only the person who added a place, or who made the hangout, can remove it.");
    return { places: places.filter((p) => p.id !== id) };
  });

/** `pick(n)` returns a random whole number from 0 up to (not including) n. */
export const spin = (group: Group, actor: string, hangoutId: string, spinId: string, pick: (n: number) => number) =>
  change(group, hangoutId, ({ places }) => {
    if (places.length < 2) throw new RuleError("Add at least 2 places to spin.");
    return { places, result: { id: spinId, placeId: places[pick(places.length)]!.id, spunBy: actor } };
  });

/** Places from the group's other wheels, newest first, that aren't on this one yet. */
export function pastPlaces(group: Group, hangoutId: string, limit = 6): string[] {
  const here = group.hangouts.find((h) => h.id === hangoutId)?.wheel?.places ?? [];
  const names: string[] = [];
  for (const h of group.hangouts.filter((h) => h.id !== hangoutId).sort((a, b) => b.date.localeCompare(a.date)))
    for (const p of h.wheel?.places ?? []) if (![...names, ...here.map((x) => x.name)].some((n) => same(n, p.name))) names.push(p.name);
  return names.slice(0, limit);
}

/** How far to turn so slice `index` of `count` stops under the pointer at the top, at least 5 full turns on from `from`. */
export function turnTo(from: number, index: number, count: number, nudge = 0) {
  const slice = 360 / count;
  const target = -(index + 0.5 + nudge) * slice;
  return from + 360 * 5 + ((((target - from) % 360) + 360) % 360);
}
