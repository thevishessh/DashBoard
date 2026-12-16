"use client";
import { useEffect, useState } from "react";
import { DOCUMENTS, queueDay } from "@/config/queue";
import type { QueueErrors } from "@/lib/queue/validate";

const KEY = "verification-token";
type Phase = { kind: "editing" } | { kind: "sending" } | { kind: "holding"; token: number };
type PublicState = { current: number | null; queue: number[] };

export default function QueueForm() {
  const [phase, setPhase] = useState<Phase>({ kind: "editing" });
  const [errors, setErrors] = useState<QueueErrors>({});
  const [formError, setFormError] = useState("");

  // A student who reloads the page sees today's token again.
  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { token: number; day: string } | null;
    if (saved && saved.day === queueDay()) setPhase({ kind: "holding", token: saved.token });
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrors({});
    setFormError("");
    setPhase({ kind: "sending" });
    const f = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid: f.get("uid"), phone: f.get("phone"), docs: f.getAll("docs") }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.token) {
        localStorage.setItem(KEY, JSON.stringify({ token: body.token, day: body.day }));
        setPhase({ kind: "holding", token: body.token });
        window.scrollTo({ top: 0 });
        return;
      }
      setPhase({ kind: "editing" });
      if (body.errors) setErrors(body.errors);
      else setFormError(body.error ?? "Your token could not be issued. Try again.");
    } catch {
      setPhase({ kind: "editing" });
      setFormError("No connection. Check your internet and try again.");
    }
  }

  if (phase.kind === "holding") return <Waiting token={phase.token} onReset={() => { localStorage.removeItem(KEY); setPhase({ kind: "editing" }); }} />;

  const control = "control mt-1 block h-11 w-full px-3 text-md";
  return (
    <>
      <h1>Take a verification token</h1>
      <p className="mt-2 text-ink-2">
        Tick the documents you have with you (original and one photocopy). You get a token number; wait until it shows on the
        screen outside the verification room.
      </p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        <div>
          <label htmlFor="uid" className="block text-sm font-medium">UID</label>
          <p id="uid-hint" className="text-xs text-muted">As printed on your ID card, for example 26ABCD1234.</p>
          <input id="uid" name="uid" required autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={10}
            aria-describedby={errors.uid ? "uid-hint uid-error" : "uid-hint"} aria-invalid={errors.uid ? true : undefined} className={`${control} uppercase`} />
          {errors.uid && <p id="uid-error" className="mt-1 text-sm text-error">{errors.uid}</p>}
        </div>
        <div>
          <label htmlFor="phone" className="block text-sm font-medium">Mobile number</label>
          <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={14}
            aria-describedby={errors.phone ? "phone-error" : undefined} aria-invalid={errors.phone ? true : undefined} className={control} />
          {errors.phone && <p id="phone-error" className="mt-1 text-sm text-error">{errors.phone}</p>}
        </div>

        <fieldset aria-describedby={errors.docs ? "docs-hint docs-error" : "docs-hint"}>
          <legend className="text-sm font-medium">Documents with you</legend>
          <p id="docs-hint" className="text-xs text-muted">Every document marked Required must be ticked. Tick the others only if they apply to you.</p>
          <div className="mt-2 divide-y divide-rule rounded-card border border-rule">
            {DOCUMENTS.map((d) => (
              <label key={d.id} className="row-link flex min-h-11 items-center gap-3 px-3 py-2 text-sm">
                <input type="checkbox" name="docs" value={d.id} className="size-5 shrink-0 accent-[var(--color-accent)]" />
                <span className="flex-1">{d.label}</span>
                <span className={`text-xs ${d.required ? "text-error" : "text-muted"}`}>{d.required ? "Required" : "If applicable"}</span>
              </label>
            ))}
          </div>
          {errors.docs && <p id="docs-error" className="mt-1 text-sm text-error">{errors.docs}</p>}
        </fieldset>

        {formError && <p role="alert" className="rounded-input border border-error/40 bg-paper-2 px-3 py-2 text-sm text-error">{formError}</p>}

        <button type="submit" className="btn btn--primary h-11 px-6" disabled={phase.kind === "sending"}>
          {phase.kind === "sending" ? "Issuing token" : "Get my token"}
        </button>
      </form>
    </>
  );
}

function Waiting({ token, onReset }: { token: number; onReset: () => void }) {
  const [s, setS] = useState<PublicState | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let live = true;
    const tick = () =>
      fetch("/api/queue", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((j) => { if (live) { setS(j); setOffline(false); } })
        .catch(() => live && setOffline(true));
    tick();
    const t = setInterval(tick, 10_000);
    return () => { live = false; clearInterval(t); };
  }, []);

  const ahead = s ? s.queue.filter((t) => t < token).length + (s.current && s.current !== token ? 1 : 0) : 0;
  const finished = s && s.current !== token && !s.queue.includes(token);

  return (
    <section aria-live="polite" className="rounded-card border border-rule bg-paper-2 p-6 text-center">
      <p className="text-sm text-muted">Your token number</p>
      <p className="mt-2 font-display text-[5rem] font-semibold leading-none text-ink tabular-nums">{token}</p>
      <p className="mt-2 text-xs text-muted">Take a screenshot of this page.</p>
      <div className="mt-6 text-md">
        {!s ? (
          <p className="text-muted">Checking the queue</p>
        ) : s.current === token ? (
          <p className="rounded-input bg-accent-soft px-3 py-3 font-medium text-ink">It is your turn. Go in for verification now.</p>
        ) : finished ? (
          <>
            <p className="text-ink-2">Your turn today is over. If you missed it, take a new token.</p>
            <button type="button" className="btn btn--quiet mt-3" onClick={onReset}>Take a new token</button>
          </>
        ) : (
          <p className="text-ink-2">
            Now serving <b className="text-ink tabular-nums">{s.current ?? "none"}</b>. {ahead} student{ahead === 1 ? "" : "s"} ahead of you.
          </p>
        )}
        {offline && <p className="mt-2 text-xs text-error">Reconnecting</p>}
      </div>
    </section>
  );
}
