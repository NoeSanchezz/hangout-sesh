"use client";
import { bestTimes, hasNoSchedule, type Slot } from "../lib/availability";
import { dayName, timeRange } from "../lib/time";
import type { Group } from "../lib/types";
import { Avatars, names, primary } from "./ui";

export function BestTimes({ group, onPick, onInvite }: { group: Group; onPick: (slot: Slot) => void; onInvite: () => void }) {
  if (group.members.length < 2)
    return (
      <div className="rounded-3xl bg-card p-6">
        <p className="text-xl font-bold">It’s just you so far</p>
        <p className="mt-1 text-soft">Add some friends and the best times show up here.</p>
        <button type="button" onClick={onInvite} className={`${primary} mt-5 w-full`}>Add friends</button>
      </div>
    );

  const unset = group.members.filter(hasNoSchedule);
  const [top, ...rest] = bestTimes(group).slice(0, 7);
  if (!top) return <p className="rounded-3xl bg-card p-6 text-lg">No two people are free at the same time in the next two weeks. Check that everyone’s schedule is right.</p>;

  const everyone = unset.length ? "Everyone looks free" : "Everyone’s free";
  const who = (s: Slot) => (!s.busy.length ? everyone : s.busy.length <= 2 ? `Everyone but ${names(s.busy, group.meId)}` : `${s.free.length} of ${group.members.length} free`);
  const all = !top.busy.length;

  return (
    <>
      {unset.length > 0 && (
        <p className="mb-3 rounded-2xl border border-line px-4 py-3">
          Still need a schedule from <strong>{names(unset, group.meId)}</strong>. For now they count as free.
        </p>
      )}
      <section aria-label="Your best bet" className={`rounded-3xl p-5 ${all ? "bg-glow text-dark" : "bg-card"}`}>
        <p className="font-semibold">Your best bet</p>
        <h2 className="mt-3 text-4xl leading-none font-extrabold tracking-tight">{dayName(top.date)}</h2>
        <p className="mt-2 text-2xl">{timeRange(top.start, top.end)}</p>
        <div className="mt-5 flex items-center gap-3">
          <Avatars people={top.free} group={group.members} />
          <p className="font-semibold">{who(top)}</p>
        </div>
        <button type="button" onClick={() => onPick(top)} className={`mt-5 w-full ${all ? "min-h-13 rounded-full bg-dark px-6 text-lg font-semibold text-ink" : primary}`}>Plan something</button>
      </section>

      {rest.length > 0 && (
        <>
          <h2 className="mt-8 mb-2 text-xl font-bold">Other good times</h2>
          <ul className="divide-y divide-seam rounded-3xl bg-card px-4">
            {rest.map((s) => (
              <li key={s.date}>
                <button type="button" onClick={() => onPick(s)} className="flex min-h-18 w-full items-center justify-between gap-3 py-3 text-left">
                  <span>
                    <span className="block text-lg leading-tight font-bold">{dayName(s.date)}</span>
                    <span className="text-soft">{timeRange(s.start, s.end)}</span>
                  </span>
                  <span className={`max-w-32 text-right leading-tight ${s.busy.length ? "text-soft" : "font-semibold text-glow"}`}>{who(s)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
