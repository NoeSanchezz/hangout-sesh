"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "../lib/client";
import { RuleError } from "../lib/hangouts";
import { openGroup } from "../lib/store";
import { toast } from "../lib/toast";
import type { Group } from "../lib/types";
import { field, primary, quiet } from "./ui";

type Invite = { id: string; name: string; people: string[]; already: boolean };
const list = new Intl.ListFormat("en", { type: "conjunction" });

function Page({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5 py-10">{children}</main>;
}

function Problem({ text }: { text: string }) {
  const router = useRouter();
  return (
    <Page>
      <h1 className="text-3xl leading-tight font-extrabold">{text}</h1>
      <button type="button" onClick={() => router.replace("/")} className={`${quiet} mt-6 min-h-13`}>Go to Hangout Sesh</button>
    </Page>
  );
}

/** Loads something once, and keeps the message if it fails. */
function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    load().then(setData, (e) => setProblem(e instanceof RuleError ? e.message : "Something went wrong. Try again."));
  }, []);
  return { data, problem };
}

function useSubmit(work: () => Promise<void>) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    setWorking(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setWorking(false);
      if (!(e instanceof RuleError)) throw e;
      setError(e.message);
    }
  }
  return { working, error, submit };
}

export function Join({ code }: { code: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const { data: invite, problem } = useLoad(async () => {
    const found = await api<Invite>("GET", `/join/${code}`);
    if (found.already) {
      openGroup(await api<Group>("GET", `/groups/${found.id}`));
      toast(`You’re already in ${found.name}. Friends who open this link type their own name.`);
      router.replace("/");
    }
    return found;
  });
  const { working, error, submit } = useSubmit(async () => {
    openGroup(await api<Group>("POST", `/join/${code}`, { name }));
    router.replace("/");
  });

  if (problem) return <Problem text={problem} />;
  if (!invite || invite.already) return null;
  const shown = invite.people.slice(0, 4);
  const more = invite.people.length - shown.length;
  return (
    <Page>
      <p className="text-lg text-soft">You’re invited to</p>
      <h1 className="text-5xl leading-none font-extrabold tracking-tight break-words">{invite.name}</h1>
      <p className="mt-3 text-xl">with {list.format(more ? [...shown, `${more} more`] : shown)}</p>
      <form className="mt-8" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void submit(); }}>
        <label className="block font-semibold">
          Your name
          <input required maxLength={24} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} className={`${field} bg-card`} />
        </label>
        <p role="alert" className="mt-2 font-semibold text-alert empty:hidden">{error}</p>
        <button disabled={working} className={`${primary} mt-4 w-full disabled:opacity-60`}>{working ? "Joining…" : "Join"}</button>
      </form>
      <p className="mt-4 text-soft">No account or password. Friends see when you’re busy, never why.</p>
    </Page>
  );
}

/** Where a private link lands. The code is after the "#", so it never shows up in server logs. */
export function Back() {
  const router = useRouter();
  const send = (confirm: boolean) => api<{ id: string; group: string; name: string }>("POST", "/back", { code: location.hash.slice(1), confirm });
  const { data: who, problem } = useLoad(() => send(false));
  const { working, error, submit } = useSubmit(async () => {
    const { id } = await send(true);
    openGroup(await api<Group>("GET", `/groups/${id}`));
    router.replace("/");
  });
  if (problem) return <Problem text={problem} />;
  if (!who) return null;
  return (
    <Page>
      <h1 className="text-4xl leading-tight font-extrabold break-words">Are you {who.name}?</h1>
      <p className="mt-3 text-xl">This is {who.name}’s private link to {who.group}. It signs you in as {who.name}.</p>
      <p className="mt-2 text-soft">If you’re a friend, ask {who.name} for the invite link instead.</p>
      <p role="alert" className="mt-3 font-semibold text-alert empty:hidden">{error}</p>
      <button type="button" disabled={working} onClick={() => void submit()} className={`${primary} mt-6 disabled:opacity-60`}>Yes, I’m {who.name}</button>
      <button type="button" onClick={() => router.replace("/")} className={`${quiet} mt-2 min-h-13`}>No, I’m a friend</button>
    </Page>
  );
}
