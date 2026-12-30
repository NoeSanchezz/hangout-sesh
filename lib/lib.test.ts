import assert from "node:assert/strict";
import { test } from "node:test";
import { bestOnDay, bestTimes, hasNoSchedule, startsOn, suggestTime } from "./availability.ts";
import { daysLabel, deleteBusy, saveBusy, setOff, type BusyDraft } from "./busy.ts";
import { googleUrl, icsFile } from "./calendar.ts";
import { answerHangout, createHangout, deleteHangout, restoreHangout, updateHangout } from "./hangouts.ts";
import { again, inviteText } from "./invite.ts";
import { upgradeGroup } from "./migrate.ts";
import { sampleGroup } from "./sample.ts";
import { dateKey, dayName, monthGrid, span, timeRange } from "./time.ts";
import type { Group, HangoutDraft, Member } from "./types.ts";
import { addPlace, MOST_PLACES, pastPlaces, removePlace, spin, turnTo } from "./wheel.ts";

const now = new Date(2027, 0, 4, 10, 40); // a Monday
const FRI = "2027-01-08";
const draft: HangoutDraft = { kind: "movie", title: " Movie ", date: FRI, start: "19:00", end: "22:00", place: "" };
const shift = (start: string, end: string, days: number[] = [5]): BusyDraft => ({ label: "Work", start, end, days });
const someone = (id: string, ...busy: BusyDraft[]): Member => busy.reduce((m, b, i) => saveBusy(m, `${id}${i}`, b), { id, name: id.toUpperCase(), busy: [] } as Member);
const groupOf = (...members: Member[]): Group => ({ id: "g", name: "g", meId: "a", hangouts: [], members });
const empty = groupOf(someone("a"), someone("b", shift("09:00", "17:30")));
const window = (g: Group, date = FRI) => {
  const s = bestOnDay(g, date, now);
  return s && [s.start, s.end, s.free.map((m) => m.id).join("")];
};

test("windows follow real shift hours and skip time already gone", () => {
  assert.deepEqual(window(empty), ["17:30", "00:00", "ab"]);
  assert.deepEqual(window(empty, "2027-01-04"), ["11:00", "00:00", "ab"]);
  assert.equal(window(empty, "2027-01-03"), undefined);
});

test("overnight shifts carry into the next morning", () => {
  const g = groupOf(someone("a"), someone("b", shift("22:00", "10:00")));
  assert.deepEqual(window(g), ["08:00", "22:00", "ab"]);
  assert.deepEqual(window(g, "2027-01-09"), ["10:00", "00:00", "ab"]);
});

test("the biggest crew wins, and its window ignores who else comes and goes", () => {
  const g = groupOf(someone("a"), someone("b", shift("08:00", "18:00")), someone("c", shift("21:00", "23:59")));
  assert.deepEqual(window(g), ["18:00", "21:00", "abc"]);
  const never = groupOf(someone("a"), someone("b"), someone("c", shift("08:00", "13:00"), shift("14:00", "23:59")));
  assert.deepEqual(window(never), ["08:00", "00:00", "ab"]); // c's one free hour is too short to plan around
});

test("days off and one-off shifts change just that date", () => {
  const b = setOff(empty.members[1]!, "b0", FRI, true);
  assert.deepEqual(window(groupOf(someone("a"), b)), ["08:00", "00:00", "ab"]);
  assert.deepEqual(window(groupOf(someone("a"), b), "2027-01-15"), ["17:30", "00:00", "ab"]);
  assert.deepEqual(window(groupOf(someone("a"), setOff(b, "b0", FRI, false))), ["17:30", "00:00", "ab"]);
  const once = someone("b", { label: "", start: "12:00", end: "23:59", days: [], date: FRI });
  assert.deepEqual(window(groupOf(someone("a"), once)), ["08:00", "12:00", "ab"]);
  assert.equal(once.busy[0]!.label, "Busy");
});

test("people are busy during hangouts they said yes to", () => {
  const g = createHangout(empty, "a", "1", { ...draft, start: "18:00", end: "21:00" }, now);
  assert.deepEqual(window(g), ["21:00", "00:00", "ab"]);
  assert.deepEqual(window(answerHangout(g, "a", "1", "maybe")), ["17:30", "00:00", "ab"]);
});

test("with the same people free, weekends beat a sooner weeknight", () => {
  assert.deepEqual(bestTimes(empty, now).slice(0, 3).map((s) => s.date), [FRI, "2027-01-09", "2027-01-10"]);
  const sample = bestTimes({ ...sampleGroup("s", now), hangouts: [] }, now)[0]!;
  assert.deepEqual([sample.date, sample.start, sample.busy.length], ["2027-01-09", "14:00", 0]);
});

test("suggested plans are a normal length and stay inside the window", () => {
  const at = (start: string, end: string) => Object.values(suggestTime({ date: FRI, start, end })).slice(1);
  assert.deepEqual(at("17:00", "00:00"), ["18:00", "21:00"]);
  assert.deepEqual(at("21:30", "00:00"), ["21:30", "00:00"]);
  assert.deepEqual(at("12:30", "17:00"), ["12:30", "15:30"]);
});

test("busy times are checked, edited in place, and deleted", () => {
  const me = someone("a", shift("09:00", "17:00"));
  for (const bad of [{ days: [] }, { end: "09:00" }, { start: "" }]) assert.throws(() => saveBusy(me, "x", { ...shift("09:00", "17:00"), ...bad }));
  const edited = saveBusy(setOff(me, "a0", FRI, true), "a0", shift("10:00", "18:00"));
  assert.deepEqual([edited.busy.length, edited.busy[0]!.start, edited.busy[0]!.off], [1, "10:00", [FRI]]);
  assert.equal(startsOn(edited.busy[0]!, FRI), false);
  assert.equal(startsOn(edited.busy[0]!, FRI, true), true);
  assert.ok(hasNoSchedule(deleteBusy(me, "a0")));
  assert.deepEqual([[1, 2, 3, 4, 5], [4, 2], [0, 6, 5], [0, 1, 2, 3, 4, 5, 6]].map(daysLabel), ["Mon–Fri", "Tue, Thu", "Fri–Sun", "Every day"]);
});

test("data from the first version is upgraded", () => {
  const old = { ...empty, members: [{ id: "b", name: "B", usual: { 1: ["morning", "afternoon"], 5: ["afternoon", "morning"] }, dates: { [FRI]: ["late"] } }], hangouts: [{ ...draft, kind: undefined, id: "1", createdBy: "b", answers: {} }] };
  const g = upgradeGroup(old as unknown as Group);
  const [weekly, once] = g.members[0]!.busy;
  assert.deepEqual([weekly!.start, weekly!.end, weekly!.days, startsOn(weekly!, FRI)], ["08:00", "17:00", [1, 5], false]);
  assert.deepEqual([once!.date, once!.start, once!.end], [FRI, "21:00", "00:00"]);
  assert.equal(g.hangouts[0]!.kind, "other");
  assert.deepEqual(upgradeGroup(g), g);
});

test("the month grid is whole weeks starting on Sunday", () => {
  const grid = monthGrid(new Date(2027, 0, 20));
  assert.equal(grid.length % 7, 0);
  assert.deepEqual([dateKey(grid[0]!), dateKey(grid.at(-1)!)], ["2026-12-27", "2027-02-06"]);
  assert.equal(monthGrid(new Date(2026, 1, 1)).length, 28);
});

test("create trims, puts the creator in, and rejects bad drafts", () => {
  const h = createHangout(empty, "a", "1", draft, now).hangouts[0]!;
  assert.equal(h.title, "Movie");
  assert.deepEqual(h.answers, { a: "in" });
  for (const bad of [{ title: " " }, { date: "" }, { end: "19:00" }, { date: "2027-01-03" }]) assert.throws(() => createHangout(empty, "a", "1", { ...draft, ...bad }, now));
});

test("only the creator can edit or delete", () => {
  const g = createHangout(empty, "a", "1", draft, now);
  assert.throws(() => updateHangout(g, "b", "1", draft, now), /Only the person/);
  assert.throws(() => deleteHangout(g, "b", "1"), /Only the person/);
  assert.equal(deleteHangout(g, "a", "1").hangouts.length, 0);
});

test("changing the time clears answers; changing the place keeps them", () => {
  const g = answerHangout(createHangout(empty, "a", "1", draft, now), "b", "1", "in");
  assert.deepEqual(updateHangout(g, "a", "1", { ...draft, place: "AMC" }, now).hangouts[0]!.answers, { a: "in", b: "in" });
  assert.deepEqual(updateHangout(g, "a", "1", { ...draft, start: "20:00" }, now).hangouts[0]!.answers, { a: "in" });
});

test("hangouts can run past midnight", () => {
  const { start, end } = span({ date: FRI, start: "21:00", end: "01:00" });
  assert.equal(+end - +start, 4 * 3600_000);
  assert.equal(timeRange("21:00", "00:00"), "9 PM – midnight");
  assert.equal(dayName("2027-01-05", now), "Tomorrow");
});

test("calendar exports use exact moments and escape text", () => {
  const h = { ...draft, title: "Tacos, chips; salsa", place: "Maya's", id: "1", createdBy: "a", answers: {} };
  const start = new Date(2027, 0, 8, 19).toISOString().replace(/[-:]|\.\d{3}/g, "");
  assert.ok(icsFile(h, now).includes(`DTSTART:${start}\r\n`));
  assert.ok(icsFile(h, now).includes("SUMMARY:Tacos\\, chips\\; salsa"));
  const url = new URL(googleUrl(h));
  assert.equal(url.searchParams.get("text"), h.title);
  assert.ok(url.searchParams.get("dates")!.startsWith(`${start}/`));
});

test("undo brings back a deleted hangout with its answers, once", () => {
  const g = answerHangout(createHangout(empty, "a", "1", draft, now), "b", "1", "in");
  const back = restoreHangout(deleteHangout(g, "a", "1"), "a", g.hangouts[0]!);
  assert.deepEqual(back, g);
  assert.equal(restoreHangout(back, "a", g.hangouts[0]!).hangouts.length, 1);
});

test("anyone can add places and spin; editing the wheel clears the result", () => {
  let g = createHangout(empty, "a", "1", draft, now);
  assert.throws(() => spin(g, "a", "1", "s", () => 0), /at least 2/);
  g = addPlace(addPlace(g, "a", "1", "p1", " Ramen "), "b", "1", "p2", "Thai");
  assert.throws(() => addPlace(g, "b", "1", "p3", "ramen"), /already/);
  const picks = [0, 1].map((n) => spin(g, "b", "1", "s", () => n).hangouts[0]!.wheel!.result!.placeId);
  assert.deepEqual(picks, ["p1", "p2"]);
  const spun = spin(g, "b", "1", "s", () => 0);
  assert.equal(addPlace(spun, "a", "1", "p3", "BBQ").hangouts[0]!.wheel!.result, undefined);
  assert.equal(updateHangout(spun, "a", "1", { ...draft, place: "Ramen" }, now).hangouts[0]!.wheel!.result!.placeId, "p1");
  assert.throws(() => removePlace(g, "b", "1", "p1"), /Only the person/);
  assert.equal(removePlace(g, "a", "1", "p2").hangouts[0]!.wheel!.places.length, 1);
  for (let i = 2; i < MOST_PLACES; i++) g = addPlace(g, "a", "1", `x${i}`, `Place ${i}`);
  assert.throws(() => addPlace(g, "a", "1", "z", "One more"), /holds/);
});

test("the wheel stops on the place that was picked", () => {
  for (const count of [2, 3, 7, 12])
    for (let i = 0; i < count; i++)
      for (const nudge of [-0.35, 0, 0.35]) {
        const from = 137 * i;
        const turned = turnTo(from, i, count, nudge);
        const underPointer = Math.floor(((((-turned % 360) + 360) % 360) / 360) * count);
        assert.equal(underPointer, i);
        assert.ok(turned - from >= 1800);
      }
});

test("places from earlier wheels are offered without repeats", () => {
  let g = createHangout(createHangout(empty, "a", "1", draft, now), "a", "2", draft, now);
  g = addPlace(addPlace(addPlace(g, "a", "1", "p1", "Ramen"), "a", "1", "p2", "Thai"), "a", "2", "p3", "RAMEN");
  assert.deepEqual(pastPlaces(g, "2"), ["Thai"]);
});

test("invites use the real date; doing it again picks the next matching weekday", () => {
  const h = createHangout(empty, "a", "1", { ...draft, place: "AMC" }, now).hangouts[0]!;
  assert.equal(inviteText(h), "🎬 Movie\nFriday, Jan 8, 7 PM – 10 PM\nAMC\nYou in?");
  assert.equal(again({ ...h, date: "2026-12-25" }, now).date, FRI);
  assert.equal(again({ ...h, date: "2026-12-28" }, now).date, "2027-01-11"); // same weekday as today: next week
  assert.deepEqual(Object.keys(again(h, now)).toSorted(), ["date", "end", "kind", "place", "start", "title"]);
});
