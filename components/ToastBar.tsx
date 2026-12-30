"use client";
import { dismissToast, useToast } from "../lib/toast";

export function ToastBar() {
  const toast = useToast();
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 mx-auto max-w-lg px-4">
      {toast && (
        <div className="pointer-events-auto flex min-h-14 items-center justify-between gap-4 rounded-2xl bg-ink py-2 pr-2 pl-4 font-semibold text-dark shadow-[0_6px_24px_rgb(18_5_22/0.7)]">
          <span className="min-w-0 break-words">{toast.text}</span>
          {toast.undo && <button type="button" onClick={() => { toast.undo!(); dismissToast(); }} className="min-h-11 shrink-0 rounded-xl bg-dark px-5 text-ink">Undo</button>}
        </div>
      )}
    </div>
  );
}
