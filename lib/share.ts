"use client";
import { toast } from "./toast.ts";

/** Opens the phone's share menu, or copies the text when there isn't one. */
export async function share(text: string, copied = "Invite copied. Paste it in your group chat.") {
  if (navigator.share) {
    try {
      return await navigator.share({ text });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // they closed the menu
    }
  }
  toast((await copy(text)) ? copied : "Couldn’t copy on this browser.");
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // The clipboard API is missing over plain http, like a phone on the dev server.
    const box = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
    box.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.append(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  }
}
