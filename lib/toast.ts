"use client";
import { useSyncExternalStore } from "react";

export type Toast = { text: string; undo?: () => void };

let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: Toast | null) {
  clearTimeout(timer);
  current = next;
  listeners.forEach((l) => l());
}

/** A short message at the bottom of the screen. Ones with an undo stay up longer. */
export function toast(text: string, undo?: () => void) {
  set({ text, undo });
  timer = setTimeout(() => set(null), undo ? 8000 : 4000);
}
export const dismissToast = () => set(null);

export const useToast = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
