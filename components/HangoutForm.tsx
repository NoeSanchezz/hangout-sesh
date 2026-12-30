"use client";
import { useState } from "react";
import { RuleError } from "../lib/hangouts";
import { createHangout, deleteHangout, updateHangout } from "../lib/store";
import { KINDS } from "../lib/kinds";
import type { Hangout, HangoutDraft } from "../lib/types";
import { field, primary, Sheet } from "./ui";

type Props = { hangout?: Hangout; draft: HangoutDraft; onClose: () => void; onSaved: (date: string) => void };

export function HangoutForm({ hangout, draft: initial, onClose, onSaved }: Props) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<HangoutDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const moved = hangout && (hangout.date !== draft.date || hangout.start !== draft.start || hangout.end !== draft.end);
  const othersAnswered = hangout && Object.keys(hangout.answers).some((id) => id !== hangout.createdBy);

  /** Fills in a name too, unless they've typed their own. */
  function pickKind(kind: (typeof KINDS)[number]) {
    const untouched = !draft.title.trim() || KINDS.some((k) => k.title === draft.title);
    set({ kind: kind.id, ...(untouched ? { title: kind.title } : {}) });
  }

  async function run(action: () => Promise<void>) {
    setSaving(true);
    try {
      await action();
      onSaved(draft.date);
    } catch (e) {
      setSaving(false);
      if (!(e instanceof RuleError)) throw e;
      setError(e.message);
    }
  }

  return (
    <Sheet title={hangout ? "Edit hangout" : "New hangout"} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => (hangout ? updateHangout(hangout.id, draft) : createHangout(draft)));
        }}
      >
        <div role="group" aria-label="Type of hangout" className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1">
          {KINDS.map((k) => (
            <button key={k.id} type="button" aria-pressed={draft.kind === k.id} onClick={() => pickKind(k)}
              style={draft.kind === k.id ? { background: k.color } : undefined}
              className={`grid min-h-18 w-18 shrink-0 place-content-center rounded-2xl text-center text-sm font-semibold ${draft.kind === k.id ? "text-dark" : "bg-page"}`}>
              <span className="text-2xl leading-tight" aria-hidden>{k.emoji}</span>
              {k.label}
            </button>
          ))}
        </div>
        <label className="block font-semibold">
          What’s the plan?
          <input value={draft.title} maxLength={60} onChange={(e) => set({ title: e.target.value })} placeholder="Taco night" className={field} />
        </label>
        <label className="block font-semibold">
          Day
          <input type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} className={field} />
        </label>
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
        <label className="block font-semibold">
          Where? <span className="font-normal text-soft">(optional)</span>
          <input value={draft.place} maxLength={80} onChange={(e) => set({ place: e.target.value })} className={field} />
        </label>
        {moved && othersAnswered && <p className="text-soft">Changing the time clears everyone’s answers, so they can check the new one.</p>}
        <p role="alert" className="font-semibold text-alert empty:hidden">{error}</p>
        <button disabled={saving} className={`${primary} w-full disabled:opacity-60`}>{hangout ? "Save changes" : "Suggest it"}</button>
      </form>
      {hangout && <button type="button" disabled={saving} onClick={() => void run(() => deleteHangout(hangout.id))} className="mt-3 min-h-11 w-full font-semibold text-alert">Delete hangout</button>}
    </Sheet>
  );
}
