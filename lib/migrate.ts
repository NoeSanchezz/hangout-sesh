// Upgrades data saved by the first trial version, where people marked four blocks a day.
import type { BusyTime, Group, Member } from "./types.ts";

type OldMember = { id: string; name: string; usual?: Record<string, string[]>; dates?: Record<string, string[]> };

const BLOCKS = [["morning", 8, 12], ["afternoon", 12, 17], ["evening", 17, 21], ["late", 21, 24]] as const;
const time = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;

function spans(blocks: string[]) {
  const out: { start: number; end: number }[] = [];
  for (const [id, start, end] of BLOCKS) {
    if (!blocks.includes(id)) continue;
    const last = out.at(-1);
    if (last?.end === start) last.end = end;
    else out.push({ start, end });
  }
  return out;
}

function upgradeMember(m: OldMember | Member): Member {
  if ("busy" in m) return m;
  const weekly = new Map<string, BusyTime>();
  const changed = Object.keys(m.dates ?? {});
  for (const [day, blocks] of Object.entries(m.usual ?? {}))
    for (const s of spans(blocks)) {
      const key = `${s.start}-${s.end}`;
      const item = weekly.get(key) ?? { id: `${m.id}-${key}`, label: "Busy", start: time(s.start), end: time(s.end), days: [], off: changed };
      item.days.push(Number(day));
      weekly.set(key, item);
    }
  const oneOffs = Object.entries(m.dates ?? {}).flatMap(([date, blocks]) =>
    spans(blocks).map((s): BusyTime => ({ id: `${m.id}-${date}-${s.start}`, label: "Busy", start: time(s.start), end: time(s.end), days: [], date, off: [] })),
  );
  return { id: m.id, name: m.name, busy: [...weekly.values(), ...oneOffs] };
}

export const upgradeGroup = (g: Group): Group => ({
  ...g,
  members: g.members.map(upgradeMember),
  hangouts: g.hangouts.map((h) => ({ ...h, kind: h.kind ?? "other" })),
});
