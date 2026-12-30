"use client";
import { primary, quiet, Sheet } from "./ui";

const STEPS = [
  { title: "Add when you’re busy", text: "Put your work schedule in Calendar. Friends see that you’re busy, never why." },
  { title: "Check Best times", text: "It finds when the most people are free. Gold means everyone is." },
  { title: "Suggest a hangout", text: "Pick a time and give it a name. The app doesn’t send notifications, so tap Invite to tell the group chat." },
  { title: "Answer your friends", text: "Tap I’m in, Maybe or Can’t. You can change your mind anytime." },
];

/** `onSchedule` adds a shortcut for people who haven't put in a schedule yet. */
export function Guide({ onClose, onSchedule }: { onClose: () => void; onSchedule?: () => void }) {
  return (
    <Sheet title="How it works" onClose={onClose}>
      <ol className="space-y-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-page text-lg font-bold text-main" aria-hidden>{i + 1}</span>
            <div>
              <h3 className="text-lg leading-tight font-bold">{s.title}</h3>
              <p className="mt-0.5 text-soft">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-5 rounded-2xl bg-page px-4 py-3"><span aria-hidden>🎡 </span>Can’t agree on food? Open the meal wheel on any hangout, add places and spin.</p>
      <div className="mt-5 grid gap-2">
        {onSchedule && <button type="button" onClick={onSchedule} className={primary}>Add my schedule</button>}
        <button type="button" onClick={onClose} className={onSchedule ? `${quiet} min-h-13` : primary}>{onSchedule ? "Look around first" : "Got it"}</button>
      </div>
    </Sheet>
  );
}
