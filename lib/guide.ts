"use client";
const KEY = "hangout-sesh:guide";
let seen = false;

/** Whether this device has been shown the guide. */
export function guideSeen() {
  try {
    return seen || localStorage.getItem(KEY) !== null;
  } catch {
    return seen;
  }
}

export function markGuideSeen() {
  seen = true;
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // Private browsing can refuse storage; it may show again next time.
  }
}
