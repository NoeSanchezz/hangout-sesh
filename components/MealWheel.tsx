"use client";
import { useEffect, useState } from "react";
import { RuleError } from "../lib/hangouts";
import { addPlace, removePlace, spinWheel, updateHangout } from "../lib/store";
import { toast } from "../lib/toast";
import type { Group, Hangout } from "../lib/types";
import { MOST_PLACES, pastPlaces, turnTo } from "../lib/wheel";
import { field, primary, quiet, Sheet } from "./ui";

const COLORS = ["#ffb48a", "#c3b0ff", "#8fd3ff", "#97e6b8", "#ffa6d6", "#e6c8a8", "#f2e2ea"];
const SPIN_MS = 4200;

/** Neighbors never match, including the last slice against the first. */
const colorOf = (i: number, count: number) => COLORS[i === count - 1 && i % COLORS.length === 0 && i > 0 ? 3 : i % COLORS.length];
const short = (name: string) => (name.length > 13 ? `${name.slice(0, 12).trimEnd()}…` : name);

function Dial({ names, turn, spinning }: { names: string[]; turn: number; spinning: boolean }) {
  const slice = 360 / names.length;
  const point = (deg: number) => `${100 + 98 * Math.sin((deg * Math.PI) / 180)} ${100 - 98 * Math.cos((deg * Math.PI) / 180)}`;
  return (
    <div className="relative mx-auto w-full max-w-76" aria-hidden>
      <svg viewBox="0 0 24 20" className="absolute -top-2 left-1/2 z-1 w-8 -translate-x-1/2"><path d="M2 1h20L12 19z" fill="#fff3ee" stroke="#38203f" strokeWidth="2" strokeLinejoin="round" /></svg>
      <svg viewBox="0 0 200 200" className="block w-full" style={{ transform: `rotate(${turn}deg)`, transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.7, 0.1, 1)` : "none" }}>
        {names.length < 2 && <circle cx="100" cy="100" r="98" fill={names.length ? COLORS[0] : "#6d4377"} />}
        {names.map((name, i) => (
          <g key={name} data-place={name}>
            {names.length > 1 && <path d={`M100 100L${point(i * slice)}A98 98 0 ${slice > 180 ? 1 : 0} 1 ${point((i + 1) * slice)}Z`} fill={colorOf(i, names.length)} />}
            <text x="192" y="100" textAnchor="end" dominantBaseline="central" fontSize={names.length > 8 ? 9.5 : 11.5} fontWeight="700" fill="#2a0e22" transform={`rotate(${(i + 0.5) * slice - 90} 100 100)`}>{short(name)}</text>
          </g>
        ))}
        <circle cx="100" cy="100" r="13" fill="#38203f" />
      </svg>
    </div>
  );
}

export function MealWheel({ hangout: h, group, onClose }: { hangout: Hangout; group: Group; onClose: () => void }) {
  const places = h.wheel?.places ?? [];
  const result = h.wheel?.result;
  const winner = places.find((p) => p.id === result?.placeId);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const angle = (from: number) => turnTo(from, places.indexOf(winner!), places.length, result?.id ? (parseInt(result.id.slice(0, 4), 16) / 0xffff) * 0.7 - 0.35 : 0);
  const [turn, setTurn] = useState(() => (winner ? angle(0) : 0));
  const [spinning, setSpinning] = useState(false);
  const [asking, setAsking] = useState(false);

  // A new result turns the wheel, whoever spun it, so friends with it open watch the same spin.
  const [seen, setSeen] = useState(result?.id);
  if (result?.id !== seen) {
    setSeen(result?.id);
    if (winner) setTurn(angle(turn));
    setSpinning(!!winner && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  useEffect(() => {
    if (!spinning) return;
    const timer = setTimeout(() => setSpinning(false), SPIN_MS);
    return () => clearTimeout(timer);
  }, [spinning, seen]);

  const mine = h.createdBy === group.meId;
  const nameOf = (id: string) => (id === group.meId ? "You" : (group.members.find((m) => m.id === id)?.name ?? "Someone"));
  const suggestions = pastPlaces(group, h.id);

  async function run(action: () => Promise<void>) {
    try {
      await action();
      setError("");
      return true;
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      setError(e.message);
      return false;
    }
  }

  async function spin() {
    setAsking(true);
    await run(() => spinWheel(h.id));
    setAsking(false);
  }

  async function goWithIt(place: string) {
    if (!(await run(() => updateHangout(h.id, { ...h, place })))) return;
    toast(`${h.title} is at ${place}`);
    onClose();
  }

  return (
    <Sheet title="Meal wheel" onClose={onClose}>
      <Dial names={places.map((p) => p.name)} turn={turn} spinning={spinning} />

      <div aria-live="polite" className="mt-4 min-h-16 text-center">
        {spinning ? (
          <p className="pt-3 text-lg text-soft">Spinning…</p>
        ) : winner ? (
          <>
            <p className="text-3xl leading-tight font-extrabold break-words">{winner.name}</p>
            <p className="text-soft">{nameOf(result!.spunBy)} spun it</p>
          </>
        ) : (
          <p className="pt-3 text-soft">{places.length < 2 ? "Add at least 2 places, then spin." : `${places.length} places on the wheel. Let it decide.`}</p>
        )}
      </div>

      <div className="mt-2 grid gap-2">
        {winner && !spinning && mine && h.place !== winner.name && (
          <button type="button" onClick={() => void goWithIt(winner.name)} className={primary}>Go with it</button>
        )}
        {places.length > 1 && (
          <button type="button" disabled={spinning || asking} onClick={() => void spin()} className={`${winner && mine && h.place !== winner.name && !spinning ? `${quiet} min-h-13 text-lg` : primary} disabled:opacity-60`}>{winner && !spinning ? "Spin again" : "Spin"}</button>
        )}
      </div>

      <form
        className="mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => addPlace(h.id, name)).then((ok) => ok && setName(""));
        }}
      >
        <label htmlFor="place" className="font-semibold">Add a place</label>
        <div className="flex items-end gap-2">
          <input id="place" value={name} maxLength={30} disabled={spinning} autoComplete="off" enterKeyHint="done" onChange={(e) => setName(e.target.value)} placeholder="Ramen, Whataburger…" className={field} />
          <button disabled={spinning} className="min-h-13 shrink-0 rounded-xl bg-ink px-5 font-semibold text-dark disabled:opacity-60">Add</button>
        </div>
        <p role="alert" className="mt-2 font-semibold text-alert empty:hidden">{error}</p>
      </form>

      {suggestions.length > 0 && places.length < MOST_PLACES && (
        <div className="mt-4">
          <p className="mb-2 text-soft">From your other wheels</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => <button key={s} type="button" disabled={spinning} onClick={() => void run(() => addPlace(h.id, s))} className={quiet}>{s}</button>)}
          </div>
        </div>
      )}

      {places.length > 0 && (
        <ul className="mt-4 divide-y divide-seam rounded-2xl bg-page px-4" aria-label="Places on the wheel">
          {places.map((p, i) => (
            <li key={p.id} className="flex min-h-13 items-center gap-3">
              <span className="size-4 shrink-0 rounded-full" style={{ background: colorOf(i, places.length) }} aria-hidden />
              <span className="min-w-0 flex-1 py-2"><span className="font-semibold break-words">{p.name}</span> <span className="text-soft">{nameOf(p.addedBy)}</span></span>
              {(mine || p.addedBy === group.meId) && <button type="button" disabled={spinning} aria-label={`Remove ${p.name}`} onClick={() => void run(() => removePlace(h.id, p.id))} className="min-h-11 font-semibold underline underline-offset-4">Remove</button>}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
