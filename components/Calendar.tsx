"use client";
import { useState } from "react";
import { bestOnDay, startsOn, type Slot } from "../lib/availability";
import { daysLabel } from "../lib/busy";
import { kindOf } from "../lib/kinds";
import { attempt, setOff } from "../lib/store";
import { dateKey, dayName, fromKey, monthGrid, timeRange } from "../lib/time";
import type { Group, Hangout } from "../lib/types";
import { BusyForm, type BusyTarget } from "./BusyForm";
import { names, primary, quiet } from "./ui";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WORK_WEEK = { label: "Work", days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00" };

type Props = {
  group: Group;
  date: string;
  onDate: (date: string) => void;
  onNew: (date: string, slot?: Slot) => void;
  onOpen: (hangout: Hangout) => void;
};

export function Calendar({ group, date, onDate, onNew, onOpen }: Props) {
  const [form, setForm] = useState<BusyTarget | null>(null);
  const month = fromKey(date); // always the month of the chosen day
  const me = group.members.find((m) => m.id === group.meId)!;
  const today = dateKey(new Date());
  const past = date < today;
  const weekly = me.busy.filter((b) => b.days.length);

  const hangoutsOn = (key: string) => group.hangouts.filter((h) => h.date === key && h.answers[me.id] !== "out").sort((a, b) => a.start.localeCompare(b.start));
  const flip = (by: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + by, 1);
    onDate(next.getMonth() === fromKey(today).getMonth() && next.getFullYear() === fromKey(today).getFullYear() ? today : dateKey(next));
  };

  const plans = hangoutsOn(date);
  const busy = me.busy.filter((b) => startsOn(b, date, true)).sort((a, b) => a.start.localeCompare(b.start));
  const slot = past || group.members.length < 2 ? undefined : bestOnDay(group, date);

  return (
    <>
      {!weekly.length && (
        <div className="mb-4 rounded-3xl bg-card p-5">
          <p className="text-xl font-bold">When do you work?</p>
          <p className="mt-1 text-soft">Add it once and the app finds times around it.</p>
          <button type="button" onClick={() => setForm({ draft: WORK_WEEK, date })} className={`${primary} mt-4 w-full`}>Add work schedule</button>
        </div>
      )}

      <section aria-label="Month" className="rounded-3xl bg-card p-3">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => flip(-1)} aria-label="Previous month" className="size-12 rounded-full text-2xl">‹</button>
          <h2 aria-live="polite" className="text-xl font-bold">{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2>
          <button type="button" onClick={() => flip(1)} aria-label="Next month" className="size-12 rounded-full text-2xl">›</button>
        </div>
        <div className="grid grid-cols-7 text-center text-sm text-soft" aria-hidden>{WEEKDAYS.map((d) => <span key={d} className="py-1">{d}</span>)}</div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {monthGrid(month).map((d) => {
            const key = dateKey(d);
            const on = key === date;
            const dayPlans = hangoutsOn(key);
            const isBusy = me.busy.some((b) => startsOn(b, key));
            const label = [d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }), dayPlans.length && `${dayPlans.length} hangout${dayPlans.length > 1 ? "s" : ""}`, isBusy && "busy part of the day"].filter(Boolean).join(", ");
            const outside = d.getMonth() !== month.getMonth();
            return (
              <button key={key} type="button" aria-label={label} aria-pressed={on} aria-current={key === today ? "date" : undefined}
                onClick={() => onDate(key)}
                className={`flex h-14 flex-col items-center gap-0.5 rounded-xl pt-1.5 ${on ? "bg-ink text-dark" : outside || key < today ? "text-soft" : ""}`}>
                <span className={`leading-tight ${key === today ? `font-extrabold underline decoration-2 underline-offset-4 ${on ? "" : "text-main"}` : "font-semibold"}`}>{d.getDate()}</span>
                {dayPlans.length > 0 ? <span className="text-base leading-none">{dayPlans.slice(0, 2).map((h) => kindOf(h.kind).emoji).join("")}</span> : null}
                {isBusy && <span className={`mt-auto mb-1 h-1 w-5 rounded-full ${on ? "bg-dark" : "bg-line"}`} />}
              </button>
            );
          })}
        </div>
      </section>

      <section aria-label={dayName(date)} className="mt-6">
        <h2 className="text-2xl font-bold">{dayName(date)}</h2>
        {slot && (
          <p className={slot.busy.length ? "text-soft" : "font-semibold text-glow"}>
            {slot.busy.length ? `Best for ${names(slot.free, me.id)}` : "Everyone’s free"}, {timeRange(slot.start, slot.end)}
          </p>
        )}

        <ul className="mt-3 space-y-2 empty:hidden">
          {plans.map((h) => (
            <li key={h.id}>
              <button type="button" onClick={() => onOpen(h)} style={{ background: kindOf(h.kind).color }} className="flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl px-4 py-2 text-left text-dark">
                <span className="min-w-0">
                  <span className="block text-lg leading-tight font-bold break-words">{h.title}</span>
                  {timeRange(h.start, h.end)}
                </span>
                <span className="text-3xl" aria-hidden>{kindOf(h.kind).emoji}</span>
              </button>
            </li>
          ))}
          {busy.map((b) => {
            const off = b.off.includes(date);
            return (
              <li key={b.id} className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-dashed border-line pr-4 pl-4">
                <span className={off ? "text-soft" : ""}>
                  <span className="block text-lg leading-tight font-bold">{b.label}</span>
                  {off ? "Off this day" : timeRange(b.start, b.end)}
                </span>
                {off ? (
                  <button type="button" onClick={() => void attempt(setOff(b.id, date, false))} className="min-h-11 font-semibold underline underline-offset-4">Put back</button>
                ) : (
                  <button type="button" aria-label={`Edit ${b.label}`} onClick={() => setForm({ draft: b, busy: b, date })} className="min-h-11 font-semibold underline underline-offset-4">Edit</button>
                )}
              </li>
            );
          })}
        </ul>
        {!plans.length && !busy.length && <p className="mt-1 text-soft">{past ? "Nothing here." : "Nothing on your calendar."}</p>}

        {!past && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onNew(date, slot)} className={`${primary} px-3`}>New hangout</button>
            <button type="button" onClick={() => setForm({ draft: { label: "Busy", days: [], date, start: "09:00", end: "17:00" }, date })} className={`${quiet} min-h-13 text-lg`}>I’m busy</button>
          </div>
        )}
      </section>

      {weekly.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-xl font-bold">Every week</h2>
          <ul className="divide-y divide-seam rounded-3xl bg-card px-4">
            {weekly.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => setForm({ draft: b, busy: b, date })} className="flex min-h-16 w-full items-center justify-between gap-3 py-2 text-left">
                  <span>
                    <span className="block text-lg leading-tight font-bold">{b.label}</span>
                    <span className="text-soft">{daysLabel(b.days)}, {timeRange(b.start, b.end)}</span>
                  </span>
                  <span className="font-semibold underline underline-offset-4">Edit</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setForm({ draft: { ...WORK_WEEK, days: [fromKey(date).getDay()] }, date })} className={`${quiet} mt-2 min-h-13 w-full`}>Add another shift or class</button>
        </section>
      )}

      {form && <BusyForm target={form} onClose={() => setForm(null)} />}
    </>
  );
}
