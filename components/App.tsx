"use client";
import { useEffect, useState } from "react";
import { findGroups, isShared, useStore, watchGroup } from "../lib/store";
import { hasNoSchedule, suggestTime } from "../lib/availability";
import { addDays, dateKey, span } from "../lib/time";
import { guideSeen, markGuideSeen } from "../lib/guide";
import { again } from "../lib/invite";
import type { Group, Hangout, HangoutDraft } from "../lib/types";
import { BestTimes } from "./BestTimes";
import { Calendar } from "./Calendar";
import { GroupSheet } from "./GroupSheet";
import { Guide } from "./Guide";
import { HangoutForm } from "./HangoutForm";
import { Hangouts } from "./Hangouts";
import { ToastBar } from "./ToastBar";
import { Avatars, primary } from "./ui";
import { Welcome } from "./Welcome";

const TABS = [
  { id: "hangouts", label: "Hangouts" },
  { id: "times", label: "Best times" },
  { id: "calendar", label: "Calendar" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function App() {
  const store = useStore();
  useEffect(() => void findGroups(), []);
  if (!store) return null; // reading this device's saved data
  const group = store.groups.find((g) => g.id === store.activeId);
  return group ? <GroupScreen key={group.id} group={group} /> : <Welcome groups={store.groups} />;
}

function GroupScreen({ group }: { group: Group }) {
  const [tab, setTab] = useState<Tab>("hangouts");
  const [form, setForm] = useState<{ draft: HangoutDraft; hangout?: Hangout } | null>(null);
  const [day, setDay] = useState(() => dateKey(new Date()));
  const [showGroup, setShowGroup] = useState(false);
  const [showGuide, setShowGuide] = useState(() => !guideSeen());
  const closeGuide = () => {
    markGuideSeen();
    setShowGuide(false);
  };

  const shared = isShared(group);
  useEffect(() => (shared ? watchGroup(group.id) : undefined), [shared, group.id]);

  const me = group.members.find((m) => m.id === group.meId)!;
  const waiting = group.hangouts.filter((h) => !h.answers[group.meId] && span(h).end > new Date()).length;

  const go = (next: Tab) => {
    setTab(next);
    window.scrollTo(0, 0);
  };
  const edit = (h: Hangout) => setForm({ hangout: h, draft: { kind: h.kind, title: h.title, date: h.date, start: h.start, end: h.end, place: h.place } });
  const blank = (date = dateKey(addDays(new Date(), 1))): HangoutDraft => ({ kind: "other", title: "", date, start: "19:00", end: "21:00", place: "" });

  return (
    <div className="mx-auto max-w-lg">
      <header className="flex items-center justify-between gap-3 px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-2">
        <button type="button" onClick={() => setShowGroup(true)} className="flex min-h-11 min-w-0 items-center gap-3 text-left">
          <Avatars people={group.members.slice(0, 3)} group={group.members} />
          <span className="truncate font-semibold underline underline-offset-4">{group.name}</span>
        </button>
      </header>

      <main className="px-4 pt-3 pb-[calc(10rem+env(safe-area-inset-bottom))]">
        <h1 className="mb-4 text-4xl font-extrabold tracking-tight">{TABS.find((t) => t.id === tab)!.label}</h1>
        {tab === "hangouts" && shared && hasNoSchedule(me) && (
          <button type="button" onClick={() => go("calendar")} className="mb-6 flex min-h-16 w-full items-center justify-between gap-4 rounded-3xl border border-line px-5 py-3 text-left">
            <span><span className="block text-lg leading-tight font-bold">When do you work?</span><span className="text-soft">Add your schedule to find times that fit.</span></span>
            <span className="shrink-0 font-semibold underline underline-offset-4">Add it</span>
          </button>
        )}
        {tab === "hangouts" && shared && group.members.length === 1 && (
          <div className="mb-6 rounded-3xl bg-card p-5">
            <p className="text-xl font-bold">Get your friends in here</p>
            <p className="mt-1 text-soft">Send one link to your group chat. They just type a name.</p>
            <button type="button" onClick={() => setShowGroup(true)} className={`${primary} mt-4 w-full`}>Invite friends</button>
          </div>
        )}
        {tab === "hangouts" && <Hangouts key={group.meId} group={group} onEdit={edit} onAgain={(h) => setForm({ draft: again(h) })} onFind={() => go("times")} />}
        {tab === "times" && <BestTimes group={group} onInvite={() => setShowGroup(true)} onPick={(s) => setForm({ draft: { kind: "other", title: "", place: "", ...suggestTime(s) } })} />}
        {tab === "calendar" && (
          <Calendar
            key={group.meId}
            group={group}
            date={day}
            onDate={setDay}
            onNew={(date, slot) => setForm({ draft: { ...blank(date), ...(slot && suggestTime(slot)) } })}
            onOpen={(h) => (h.createdBy === group.meId ? edit(h) : go("hangouts"))}
          />
        )}
      </main>

      {tab === "hangouts" && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] mx-auto flex max-w-lg justify-end px-4">
          <button type="button" onClick={() => setForm({ draft: blank() })} className={`${primary} pointer-events-auto shadow-[0_6px_24px_rgb(18_5_22/0.7)]`}>New hangout</button>
        </div>
      )}

      <ToastBar />

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 border-t border-seam bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-lg grid-cols-3 gap-1 p-2">
          {TABS.map((t) => (
            <button key={t.id} type="button" aria-current={tab === t.id ? "page" : undefined} onClick={() => go(t.id)} className={`min-h-12 rounded-full font-semibold ${tab === t.id ? "bg-page text-main" : "text-soft"}`}>
              {t.label}
              {t.id === "hangouts" && waiting > 0 && <span className="ml-1.5 inline-grid size-6 place-items-center rounded-full bg-main text-sm font-bold text-dark"><span className="sr-only">, </span>{waiting}<span className="sr-only"> need your answer</span></span>}
            </button>
          ))}
        </div>
      </nav>

      {form && <HangoutForm hangout={form.hangout} draft={form.draft} onClose={() => setForm(null)} onSaved={(date) => { setForm(null); if (tab === "calendar") setDay(date); else go("hangouts"); }} />}
      {showGroup && <GroupSheet group={group} onClose={() => setShowGroup(false)} onGuide={() => { setShowGroup(false); setShowGuide(true); }} />}
      {showGuide && <Guide onClose={closeGuide} onSchedule={hasNoSchedule(me) ? () => { closeGuide(); go("calendar"); } : undefined} />}
    </div>
  );
}
