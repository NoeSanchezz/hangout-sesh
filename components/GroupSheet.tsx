"use client";
import { useState } from "react";
import { RuleError } from "../lib/hangouts";
import { share } from "../lib/share";
import { inviteLink, isShared, leaveGroup, privateLink, removeMember, resetInvite, shareGroup, switchGroup, viewAs } from "../lib/store";
import { toast } from "../lib/toast";
import type { Group } from "../lib/types";
import { Avatars, field, primary, quiet, Sheet } from "./ui";

/** Asks once more before doing something that can't be undone. */
type Ask = { text: string; yes: string; run: () => Promise<void> };

export function GroupSheet({ group, onClose, onGuide }: { group: Group; onClose: () => void; onGuide: () => void }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [link, setLink] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const shared = isShared(group);
  const sample = group.members.some((m) => m.id === "you");
  const meName = group.members.find((m) => m.id === group.meId)?.name;
  const owner = group.ownerId === group.meId;

  async function run(work: () => Promise<unknown>) {
    setWorking(true);
    setError("");
    try {
      await work();
      setAsk(null);
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      setError(e.message);
    } finally {
      setWorking(false);
    }
  }

  if (ask)
    return (
      <Sheet title={ask.yes} onClose={onClose}>
        <p className="text-lg">{ask.text}</p>
        <p role="alert" className="mt-3 font-semibold text-alert empty:hidden">{error}</p>
        <div className="mt-5 grid gap-2">
          <button type="button" disabled={working} onClick={() => run(ask.run)} className={`${primary} disabled:opacity-60`}>{ask.yes}</button>
          <button type="button" onClick={() => { setAsk(null); setError(""); }} className={`${quiet} min-h-13`}>Go back</button>
        </div>
      </Sheet>
    );

  if (link)
    return (
      <Sheet title="Your private link" onClose={onClose}>
        <p className="text-lg font-semibold text-alert">Don’t send this to friends. Whoever opens it is signed in as {meName}.</p>
        <p className="mt-2 text-soft">Open it on your other phone, or save it in case you lose this one. Getting a new one turns off the old one.</p>
        <input readOnly aria-label="Your private link" value={link} onFocus={(e) => e.target.select()} className={field} />
        <div className="mt-4 grid gap-2">
          <button type="button" onClick={() => void share(`PRIVATE: signs you in to Hangout Sesh as ${meName}. Don’t share it.\n${link}`, "Copied. Save it somewhere only you can see.")} className={`${quiet} min-h-13`}>Save it for myself</button>
          <button type="button" onClick={() => setLink("")} className="min-h-11 font-semibold underline underline-offset-4">Go back to invite friends</button>
        </div>
      </Sheet>
    );

  return (
    <Sheet title={group.name} onClose={onClose}>
      {shared ? (
        <>
          <button type="button" onClick={() => void share(`Join ${group.name} on Hangout Sesh so we can find a time that works:\n${inviteLink(group)}`)} className={`${primary} w-full`}>Send invite link</button>
          <p className="mt-2 text-soft">This is the one for your friends. They open it and type their own name.</p>
        </>
      ) : sample ? (
        <p className="text-soft">These friends are made up. Tap anyone to see the app as them, then go to All groups to start your own.</p>
      ) : (
        <>
          <p className="text-soft">This group is only on this device. Share it to get an invite link. Your schedule and upcoming hangouts come along; friends join with their own names.</p>
          <button type="button" disabled={working} onClick={() => run(() => shareGroup(group))} className={`${primary} mt-3 w-full disabled:opacity-60`}>{working ? "Sharing…" : "Share this group"}</button>
        </>
      )}
      <p role="alert" className="mt-2 font-semibold text-alert empty:hidden">{error}</p>

      <ul className="mt-4 space-y-1.5" aria-label="People">
        {group.members.map((m) => {
          const me = m.id === group.meId;
          const row = `flex min-h-13 w-full items-center gap-3 rounded-2xl border px-3 text-left ${me ? "border-main bg-page" : "border-seam"}`;
          const who = <><Avatars people={[m]} group={group.members} /><span className="min-w-0 font-semibold break-words">{m.name}</span></>;
          return (
            <li key={m.id}>
              {shared ? (
                <div className={row}>
                  {who}
                  {me && <span className="ml-auto text-soft">You</span>}
                  {owner && !me && (
                    <button type="button" aria-label={`Remove ${m.name}`} className="ml-auto min-h-11 font-semibold underline underline-offset-4"
                      onClick={() => setAsk({ yes: `Remove ${m.name}`, text: `${m.name} won’t see this group anymore, and their schedule is deleted. They can still use the invite link to come back, unless you reset it.`, run: () => removeMember(group, m.id) })}>Remove</button>
                  )}
                </div>
              ) : (
                <button type="button" aria-pressed={me} onClick={() => viewAs(m.id)} className={row}>
                  {who}
                  {me && <span className="ml-auto text-soft">Viewing as</span>}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-6 grid gap-2 border-t border-seam pt-5">
        <button type="button" onClick={onGuide} className={`${quiet} min-h-13`}>How it works</button>
        <button type="button" onClick={() => switchGroup(null)} className={`${quiet} min-h-13`}>All groups</button>
        {shared && <button type="button" disabled={working} onClick={() => run(async () => setLink(await privateLink(group)))} className={`${quiet} min-h-13`}>Use my other phone</button>}
        {shared && owner && (
          <button type="button" className={`${quiet} min-h-13`}
            onClick={() => setAsk({ yes: "Reset invite link", text: "The old link stops working for anyone who hasn’t joined yet. People already in the group stay in.", run: async () => { await resetInvite(group); toast("New invite link is ready"); } })}>Reset invite link</button>
        )}
        <button type="button" className="min-h-11 font-semibold text-alert"
          onClick={() =>
            setAsk(
              shared && !owner
                ? { yes: "Leave group", text: "Your schedule and answers are deleted. Hangouts you made stay, and the person who started the group takes them over.", run: () => leaveGroup(group) }
                : { yes: "Delete group", text: shared ? "This deletes the group, its hangouts and everyone’s schedules, for everyone. It can’t be undone." : "This deletes the group from this device. It can’t be undone.", run: () => leaveGroup(group) },
            )}>{shared && !owner ? "Leave group" : "Delete group"}</button>
      </div>
    </Sheet>
  );
}
