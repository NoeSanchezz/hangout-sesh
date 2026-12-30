"use client";
import { useState } from "react";
import type { BusyDraft } from "../lib/busy";
import { RuleError } from "../lib/hangouts";
import { deleteBusy, saveBusy, setOff } from "../lib/store";
import { fromKey } from "../lib/time";
import type { BusyTime } from "../lib/types";
import { field, primary, quiet, Sheet } from "./ui";

const LABELS = ["Work", "Class", "Busy"];
const WEEK = [["S", "Sunday"], ["M", "Monday"], ["T", "Tuesday"], ["W", "Wednesday"], ["T", "Thursday"], ["F", "Friday"], ["S", "Saturday"]] as const;
const pick = (on: boolean) => (on ? "bg-ink text-dark" : "bg-page");

/** `date` is the day it was opened from, used for one-offs and days off. */
export type BusyTarget = { draft: BusyDraft; date: string; busy?: BusyTime };

export function BusyForm({ target, onClose }: { target: BusyTarget; onClose: () => void }) {
  const { busy, date } = target;
  const [draft, setDraft] = useState(target.draft);
  const [weekly, setWeekly] = useState(target.draft.days.length > 0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function run(action: () => Promise<void>) {
    setSaving(true);
    try {
      await action();
      onClose();
    } catch (e) {
      setSaving(false);
      if (!(e instanceof RuleError)) throw e;
      setError(e.message);
    }
  }

  const set = (patch: Partial<BusyDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const overnight = draft.start && draft.end && draft.end < draft.start && draft.end !== "00:00";
  const day = fromKey(date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

  function repeat(on: boolean) {
    setWeekly(on);
    if (on && !draft.days.length) set({ days: [fromKey(draft.date || date).getDay()] });
    if (!on && !draft.date) set({ date });
  }

  return (
    <Sheet title={busy ? "Edit busy time" : "Add busy time"} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (weekly && !draft.days.length) setError("Pick at least one day.");
          else void run(() => saveBusy(busy?.id, { ...draft, days: weekly ? draft.days : [] }));
        }}
      >
        <div>
          <div role="group" aria-label="What is it?" className="grid grid-cols-3 gap-2">
            {LABELS.map((l) => (
              <button key={l} type="button" aria-pressed={draft.label === l} onClick={() => set({ label: l })} className={`min-h-12 rounded-full font-semibold ${pick(draft.label === l)}`}>{l}</button>
            ))}
          </div>
          <p className="mt-2 text-soft">Friends only see when you’re free, not this label.</p>
        </div>

        <div role="group" aria-label="How often" className="grid grid-cols-2 gap-1 rounded-full bg-page p-1">
          <button type="button" aria-pressed={weekly} onClick={() => repeat(true)} className={`min-h-11 rounded-full font-semibold ${pick(weekly)}`}>Every week</button>
          <button type="button" aria-pressed={!weekly} onClick={() => repeat(false)} className={`min-h-11 rounded-full font-semibold ${pick(!weekly)}`}>Just once</button>
        </div>

        {weekly ? (
          <div role="group" aria-label="Days" className="grid grid-cols-7 gap-1.5">
            {WEEK.map(([letter, name], d) => {
              const on = draft.days.includes(d);
              return (
                <button key={name} type="button" aria-label={name} aria-pressed={on} onClick={() => set({ days: on ? draft.days.filter((x) => x !== d) : [...draft.days, d] })}
                  className={`min-h-12 rounded-xl font-bold ${on ? "bg-main text-dark" : "bg-page"}`}>{letter}</button>
              );
            })}
          </div>
        ) : (
          <label className="block font-semibold">
            Day
            <input type="date" value={draft.date ?? ""} onChange={(e) => set({ date: e.target.value })} className={field} />
          </label>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block min-w-0 font-semibold">
            Starts
            <input type="time" value={draft.start} onChange={(e) => set({ start: e.target.value })} className={field.replace("px-4", "")} />
          </label>
          <label className="block min-w-0 font-semibold">
            Ends
            <input type="time" value={draft.end} onChange={(e) => set({ end: e.target.value })} className={field.replace("px-4", "")} />
          </label>
        </div>
        {overnight && <p className="text-soft">Ends the next morning.</p>}
        <p role="alert" className="font-semibold text-alert empty:hidden">{error}</p>
        <button disabled={saving} className={`${primary} w-full disabled:opacity-60`}>Save</button>
      </form>

      {busy && (
        <div className="mt-3 grid gap-2">
          {busy.days.includes(fromKey(date).getDay()) && !busy.off.includes(date) && (
            <button type="button" disabled={saving} onClick={() => void run(() => setOff(busy.id, date, true))} className={`${quiet} min-h-13`}>I’m off on {day}</button>
          )}
          <button type="button" disabled={saving} onClick={() => void run(() => deleteBusy(busy.id))} className="min-h-11 font-semibold text-alert">
            {busy.days.length ? "Delete every week" : "Delete"}
          </button>
        </div>
      )}
    </Sheet>
  );
}
