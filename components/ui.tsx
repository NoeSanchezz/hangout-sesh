"use client";
import { useEffect, useRef } from "react";
import type { Member } from "../lib/types";
import { ToastBar } from "./ToastBar";

export const primary = "min-h-13 rounded-full bg-main px-6 py-3 text-lg font-semibold text-dark";
export const quiet = "min-h-11 rounded-full border border-line px-4 py-2 font-semibold";
export const field = "mt-1.5 block min-h-13 w-full min-w-0 rounded-xl border border-line bg-page px-4 py-3 font-normal";

/** Bottom sheet. Unmount it to close; Escape and a tap outside both call onClose. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Only the backdrop: taps inside land on children, or within the sheet's own box.
        const box = e.currentTarget.getBoundingClientRect();
        if (e.target === e.currentTarget && e.clientY < box.top) onClose();
      }}
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id="sheet-title" className="text-2xl font-bold">{title}</h2>
        <button type="button" onClick={onClose} className={quiet}>Close</button>
      </div>
      {children}
      <ToastBar />
    </dialog>
  );
}

const COLORS = ["#ffb48a", "#c3b0ff", "#8fd3ff", "#97e6b8", "#ffa6d6", "#e6c8a8"];

export function Avatars({ people, group }: { people: Member[]; group: Member[] }) {
  return (
    <span className="flex -space-x-1.5" aria-hidden>
      {people.map((m) => (
        <span
          key={m.id}
          style={{ background: COLORS[group.indexOf(m) % COLORS.length] }}
          className="grid size-8 place-items-center rounded-full border-2 border-card text-sm font-bold text-dark"
        >
          {m.name.slice(0, 1).toUpperCase()}
        </span>
      ))}
    </span>
  );
}

const list = new Intl.ListFormat("en", { type: "conjunction" });
export const names = (people: Member[], meId: string) => list.format(people.map((m) => (m.id === meId ? "you" : m.name)));
