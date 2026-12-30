import type { KindId } from "./kinds.ts";

/** A stretch of time someone can't make. Times are local, "18:30"; an end at or before the start means the next day. */
export type BusyTime = {
  id: string;
  label: string;
  start: string;
  end: string;
  /** Weekdays it repeats on (0 = Sunday). Empty for a one-off. */
  days: number[];
  /** The day of a one-off, "2027-01-02". */
  date?: string;
  /** Dates a repeating one doesn't apply, like a day off. */
  off: string[];
};

export type Member = { id: string; name: string; busy: BusyTime[] };

export type Answer = "in" | "maybe" | "out";

export type HangoutDraft = {
  kind: KindId;
  title: string;
  /** Local date, "2027-01-02". */
  date: string;
  /** Local times, "18:30". An end at or before the start means the next day. */
  start: string;
  end: string;
  place: string;
};

export type Wheel = {
  places: { id: string; name: string; addedBy: string }[];
  /** `id` is new for every spin, so landing on the same place twice still counts as a new spin. */
  result?: { id: string; placeId: string; spunBy: string };
};

export type Hangout = HangoutDraft & { id: string; createdBy: string; answers: Record<string, Answer>; wheel?: Wheel };

export type Group = {
  id: string;
  name: string;
  meId: string;
  /** Who started it. */
  ownerId?: string;
  members: Member[];
  hangouts: Hangout[];
  /** The code in the invite link. */
  invite?: string;
  /** Goes up with every change, so the app can ask "anything new since 12?" */
  version?: number;
};
