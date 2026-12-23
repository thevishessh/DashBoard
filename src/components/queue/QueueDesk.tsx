"use client";
import { useCallback, useEffect, useState } from "react";
import { DOCUMENTS } from "@/config/queue";
import { say } from "@/components/mascot/say";
import type { DeskStudent } from "@/lib/queue/repo";

type Desk = {
  current: DeskStudent | null;
  waiting: number;
  verified: number;
  absent: number;
  recent: { token: number; uid: string; name: string; status: string; doneBy: string; doneAt: string }[];
};

/** Staff module: the student at the desk with the documents they ticked; one click finishes them and calls the next. */
export default function QueueDesk() {
  const [d, setD] = useState<Desk | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/staff/queue", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setD(j);
      setError("");
    } catch (e) {
      setError((e as Error).message || "The queue could not be loaded.");
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  async function finish(outcome: "verified" | "absent") {
    const c = d?.current;
    if (!c) return;
    if (outcome === "absent" && !confirm(`Mark token ${c.token} as not present and call the next student?`)) return;
    setBusy(true);
    try {
      const r = await fetch("/api/staff/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: c.token, outcome }),
      });
      if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? "The update could not be saved.");
      else say(outcome === "verified" ? "Verified" : "Absent");
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (!d) return <p className="text-muted">{error || "Loading the queue"}</p>;
  const c = d.current;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-labelledby="desk-head" aria-live="polite" className="min-w-0 panel p-5 md:p-6">
        <h2 id="desk-head" className="text-section">At the desk</h2>
        {error && <p role="alert" className="mt-3 rounded-input border border-error/40 bg-paper-2 px-3 py-2 text-sm text-error">{error}</p>}
        {!c ? (
          <p className="mt-4 text-ink-2">No one is waiting. The next student who takes a token is called here automatically.</p>
        ) : (
          <>
            <p className="mt-3 flex items-baseline gap-3">
              <span className="text-sm text-muted">Token</span>
              <span className="font-display text-[3.5rem] font-semibold leading-none tabular-nums">{c.token}</span>
            </p>
            <dl className="mt-5 grid grid-cols-[9rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted">Name</dt><dd className="font-medium">{c.name || "Not in the list"}</dd>
              <dt className="text-muted">UID</dt><dd className="uid">{c.uid}</dd>
              <dt className="text-muted">Program</dt><dd>{c.program}</dd>
              <dt className="text-muted">School</dt><dd>{c.institute}</dd>
              <dt className="text-muted">Mobile</dt><dd className="tabular-nums">{c.phone}</dd>
              <dt className="text-muted">Status in sheet</dt><dd>{c.sheetStatus || "None"}</dd>
              {c.pendingDocs && (<><dt className="text-muted">Pending in sheet</dt><dd>{c.pendingDocs}</dd></>)}
            </dl>
            <h3 className="mt-6 text-sm font-medium">Documents the student ticked</h3>
            <ul className="mt-2 divide-y divide-rule border-y border-rule text-sm">
              {DOCUMENTS.map((doc) => {
                const has = c.docs.includes(doc.id);
                return (
                  <li key={doc.id} className={`flex items-center gap-3 px-3 py-2 ${has ? "" : "text-muted"}`}>
                    <span aria-hidden className="w-4 text-center">{has ? "✓" : "–"}</span>
                    <span className="flex-1">{doc.label}</span>
                    <span className="text-xs">{has ? "Has it" : "Not ticked"}</span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" className="btn btn--primary h-11 px-6" disabled={busy} onClick={() => finish("verified")}>
                Verified, call next
              </button>
              <button type="button" className="btn btn--quiet h-11 border border-rule px-6" disabled={busy} onClick={() => finish("absent")}>
                Not present, skip
              </button>
            </div>
            <p className="mt-3 text-xs text-muted">Update the student&apos;s status in the verification sheet as usual; this only moves the queue.</p>
          </>
        )}
      </section>

      <aside className="space-y-5">
        <section className="panel p-5">
          <h2 className="text-section">Today</h2>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            {([["Waiting", d.waiting], ["Verified", d.verified], ["Absent", d.absent]] as const).map(([k, v]) => (
              <div key={k}><dd className="font-display text-2xl font-semibold tabular-nums">{v}</dd><dt className="text-xs text-muted">{k}</dt></div>
            ))}
          </dl>
        </section>
        <section className="panel p-5">
          <h2 className="text-section">Recently finished</h2>
          {d.recent.length === 0 ? (
            <p className="mt-2 text-sm text-muted">None yet today.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {d.recent.map((r) => (
                <li key={r.token} className="flex gap-2">
                  <span className="w-8 tabular-nums text-muted">{r.token}</span>
                  <span className="min-w-0 flex-1 truncate">{r.name || r.uid}</span>
                  <span className={r.status === "verified" ? "text-ink-2" : "text-muted"}>{r.status === "verified" ? "Verified" : "Absent"}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}
