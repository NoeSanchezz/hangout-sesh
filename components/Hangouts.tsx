"use client";
import { useState } from "react";
import { googleUrl, icsFile } from "../lib/calendar";
import { inviteText } from "../lib/invite";
import { KINDS, kindOf } from "../lib/kinds";
import { share } from "../lib/share";
import { answerHangout, attempt, inviteLink } from "../lib/store";
import { dayName, span, timeRange } from "../lib/time";
import type { Answer, Group, Hangout } from "../lib/types";
import { MealWheel } from "./MealWheel";
import { Avatars, names, primary, quiet, Sheet } from "./ui";

const ANSWERS: { id: Answer; label: string }[] = [
  { id: "in", label: "I’m in" },
  { id: "maybe", label: "Maybe" },
  { id: "out", label: "Can’t" },
];

function saveIcs(h: Hangout) {
  const url = URL.createObjectURL(new Blob([icsFile(h)], { type: "text/calendar" }));
  Object.assign(document.createElement("a"), { href: url, download: "hangout.ics" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Confetti() {
  return (
    <span aria-hidden>
      {Array.from({ length: 22 }, (_, i) => {
        const angle = (i / 22) * Math.PI * 2;
        const reach = 7 + (i % 4) * 2.5;
        const style = { background: KINDS[i % 6]!.color, "--x": `${Math.cos(angle) * reach}rem`, "--y": `${Math.sin(angle) * reach * 0.7}rem`, "--r": `${i * 67}deg` };
        return <span key={i} className="confetti" style={style as React.CSSProperties} />;
      })}
    </span>
  );
}

function Card({ h, group, onEdit, onCalendar, onWheel }: { h: Hangout; group: Group; onEdit: () => void; onCalendar: () => void; onWheel: () => void }) {
  const [party, setParty] = useState(false);
  const kind = kindOf(h.kind);
  const who = (a: Answer) => group.members.filter((m) => h.answers[m.id] === a);
  const waiting = group.members.filter((m) => !h.answers[m.id]);
  const going = who("in");
  const everyone = going.length === group.members.length && going.length > 1;
  const maker = group.members.find((m) => m.id === h.createdBy);

  const places = h.wheel?.places ?? [];
  const picked = places.find((p) => p.id === h.wheel?.result?.placeId);

  function answer(a: Answer) {
    const last = a === "in" && !everyone && group.members.length > 1 && group.members.every((m) => m.id === group.meId || h.answers[m.id] === "in");
    setParty(last);
    void attempt(answerHangout(h.id, a));
  }

  return (
    <li className="relative">
      <article className="overflow-hidden rounded-3xl bg-card">
        <div style={{ background: kind.color }} className="flex items-start justify-between gap-3 p-4 text-dark">
          <div className="min-w-0">
            <h3 className="text-2xl leading-tight font-extrabold break-words">{h.title}</h3>
            <p className="mt-1 text-lg leading-snug font-semibold">{dayName(h.date)}<br />{timeRange(h.start, h.end)}</p>
          </div>
          <span className="text-5xl leading-none" aria-hidden>{kind.emoji}</span>
        </div>

        <div className="p-4">
          <p className="text-soft">{[h.place, h.createdBy === group.meId ? "your idea" : maker && `${maker.name}’s idea`].filter(Boolean).join(" · ")}</p>
          <div className="mt-3 flex items-center gap-3">
            <Avatars people={going} group={group.members} />
            {everyone ? (
              <p role="status" className="text-lg font-bold text-glow">Everyone’s in!</p>
            ) : (
              <p className="min-w-0">
                {going.length ? `${going.length} in` : "Nobody’s in yet"}
                {who("maybe").length > 0 && `, maybe ${names(who("maybe"), group.meId)}`}
                {waiting.length > 0 && `, waiting on ${names(waiting, group.meId)}`}
              </p>
            )}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label={`Your answer for ${h.title}`}>
            {ANSWERS.map((a) => {
              const on = h.answers[group.meId] === a.id;
              return (
                <button key={a.id} type="button" aria-pressed={on} onClick={() => answer(a.id)}
                  className={`min-h-12 rounded-full border font-semibold ${on ? (a.id === "in" ? "border-main bg-main text-dark" : "border-ink bg-ink text-dark") : "border-line"}`}>
                  {a.label}
                </button>
              );
            })}
          </div>
          <button type="button" onClick={onWheel} className="mt-3 flex min-h-13 w-full items-center gap-3 rounded-2xl bg-page px-4 text-left">
            <span className="text-2xl" aria-hidden>🎡</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{picked ? `The wheel says ${picked.name}` : places.length ? "Spin the meal wheel" : "Can’t pick a place to eat?"}</span>
            {!picked && places.length > 0 && <span className="shrink-0 text-soft">{places.length} {places.length === 1 ? "place" : "places"}</span>}
          </button>
          <div className="mt-2 -mb-1 flex justify-between gap-3">
            <button type="button" onClick={() => void share(inviteText(h, inviteLink(group)))} aria-label={`Invite to ${h.title}`} className="min-h-11 font-semibold underline underline-offset-4">Invite</button>
            <button type="button" onClick={onCalendar} className="min-h-11 font-semibold underline underline-offset-4">Add to calendar</button>
            {h.createdBy === group.meId && <button type="button" onClick={onEdit} aria-label={`Edit ${h.title}`} className="min-h-11 px-2 font-semibold underline underline-offset-4">Edit</button>}
          </div>
        </div>
      </article>
      {party && <Confetti />}
    </li>
  );
}

export function Hangouts({ group, onEdit, onFind, onAgain }: { group: Group; onEdit: (h: Hangout) => void; onFind: () => void; onAgain: (h: Hangout) => void }) {
  const [wheelId, setWheelId] = useState<string | null>(null);
  const wheel = group.hangouts.find((h) => h.id === wheelId);
  const [calendar, setCalendar] = useState<Hangout | null>(null);
  // Remembered until the tab closes, so a card doesn't jump away the moment you answer it.
  const [asked, setAsked] = useState(() => new Set<string>());
  const fresh = group.hangouts.filter((h) => !h.answers[group.meId] && !asked.has(h.id));
  if (fresh.length) setAsked(new Set([...asked, ...fresh.map((h) => h.id)]));
  const now = new Date();
  const upcoming = group.hangouts.filter((h) => span(h).end > now).sort((a, b) => +span(a).start - +span(b).start);
  const past = group.hangouts.filter((h) => span(h).end <= now).sort((a, b) => +span(b).start - +span(a).start).slice(0, 10);
  const nothing = !upcoming.length && (
      <div className="rounded-3xl bg-card p-6">
        <p className="text-xl font-bold">Nothing planned yet</p>
        <p className="mt-1 text-soft">See when people are free, then pick a time.</p>
        <button type="button" onClick={onFind} className={`${primary} mt-5 w-full`}>Find a time</button>
      </div>
  );
  const sections = [
    { title: "What do you think?", items: upcoming.filter((h) => asked.has(h.id)) },
    { title: "Coming up", items: upcoming.filter((h) => !asked.has(h.id)) },
  ].filter((s) => s.items.length);
  return (
    <>
      {nothing}
      {sections.map((s) => (
        <section key={s.title} className="mb-8">
          <h2 className="mb-3 text-xl font-bold">{s.title}</h2>
          <ul className="space-y-4">
            {s.items.map((h) => <Card key={h.id} h={h} group={group} onEdit={() => onEdit(h)} onCalendar={() => setCalendar(h)} onWheel={() => setWheelId(h.id)} />)}
          </ul>
        </section>
      ))}
      {past.length > 0 && (
        <section className={upcoming.length ? "" : "mt-8"}>
          <h2 className="mb-3 text-xl font-bold">Past hangouts</h2>
          <ul className="divide-y divide-seam rounded-3xl bg-card px-4">
            {past.map((h) => (
              <li key={h.id} className="flex min-h-18 items-center gap-3 py-2">
                <span className="text-3xl" aria-hidden>{kindOf(h.kind).emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block leading-tight font-bold break-words">{h.title}</span>
                  <span className="text-soft">{dayName(h.date)}</span>
                </span>
                <button type="button" onClick={() => onAgain(h)} aria-label={`Do ${h.title} again`} className={`${quiet} shrink-0`}>Do it again</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {wheel && <MealWheel hangout={wheel} group={group} onClose={() => setWheelId(null)} />}
      {calendar && (
        <Sheet title="Add to calendar" onClose={() => setCalendar(null)}>
          <p className="text-soft">If the plan changes later, you’ll need to add it again.</p>
          <div className="mt-4 grid gap-2">
            <a href={googleUrl(calendar)} target="_blank" rel="noreferrer" className={`${primary} text-center`}>Google Calendar</a>
            <button type="button" onClick={() => saveIcs(calendar)} className={`${quiet} min-h-13`}>Apple or another calendar</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
