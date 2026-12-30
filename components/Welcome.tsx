"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RuleError } from "../lib/hangouts";
import { createGroup, openSample, switchGroup } from "../lib/store";
import type { Group } from "../lib/types";
import { Guide } from "./Guide";
import { ToastBar } from "./ToastBar";
import { field, primary, quiet } from "./ui";

export function Welcome({ groups }: { groups: Group[] }) {
  const [name, setName] = useState("");
  const [me, setMe] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState("");
  const router = useRouter();

  async function start() {
    setWorking(true);
    setError("");
    try {
      await createGroup(name, me); // opens it, which closes this screen
    } catch (e) {
      setWorking(false);
      if (!(e instanceof RuleError)) throw e;
      setError(e.message);
    }
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5 py-10">
      <h1 className="text-5xl leading-none font-extrabold tracking-tight">Hangout Sesh</h1>
      <p className="mt-3 text-xl text-soft">Find a time everyone’s free, and make the plan.</p>

      {groups.length > 0 && (
        <ul className="mt-8 space-y-2" aria-label="Your groups">
          {groups.map((g) => (
            <li key={g.id}>
              <button type="button" onClick={() => switchGroup(g.id)} className="flex min-h-16 w-full items-center justify-between rounded-2xl bg-card px-5 text-left">
                <span className="text-lg font-bold">{g.name}</span>
                <span className="text-soft">{g.members.length === 1 ? "Just you" : `${g.members.length} people`}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="mt-8 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && me.trim()) void start();
        }}
      >
        <label className="block font-semibold">
          Name your group
          <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Weekend crew" className={`${field} bg-card`} />
        </label>
        <label className="block font-semibold">
          Your name
          <input required maxLength={24} autoComplete="given-name" value={me} onChange={(e) => setMe(e.target.value)} className={`${field} bg-card`} />
        </label>
        <p role="alert" className="font-semibold text-alert empty:hidden">{error}</p>
        <button disabled={working} className={`${primary} w-full disabled:opacity-60`}>{working ? "Starting…" : "Start a group"}</button>
      </form>
      <button type="button" onClick={openSample} className={`${quiet} mt-3 min-h-13 w-full`}>Look around with a sample group</button>

      <button type="button" onClick={() => setShowGuide(true)} className="mt-4 min-h-11 font-semibold underline underline-offset-4">How it works</button>
      {showGuide && <Guide onClose={() => setShowGuide(false)} />}

      <details className="mt-2">
        <summary className="min-h-11 content-center text-center font-semibold underline underline-offset-4">Have a link?</summary>
        <form
          className="mt-2"
          onSubmit={(e) => {
            e.preventDefault();
            const path = link.match(/\/join\/[\w-]+|\/back#[\w-]+/)?.[0];
            if (path) router.push(path);
            else setLinkError("That doesn’t look like a Hangout Sesh link.");
          }}
        >
          <label className="block font-semibold">
            Paste your invite or private link
            <input value={link} autoCapitalize="none" autoComplete="off" onChange={(e) => setLink(e.target.value)} className={`${field} bg-card`} />
          </label>
          <p role="alert" className="mt-2 font-semibold text-alert empty:hidden">{linkError}</p>
          <button className={`${quiet} mt-3 min-h-13 w-full`}>Open link</button>
        </form>
      </details>
      <ToastBar />
    </main>
  );
}
