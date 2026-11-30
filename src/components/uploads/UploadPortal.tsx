"use client";
import { useCallback, useEffect, useState } from "react";
import { UPLOAD_DOCS } from "@/config/queue";

type DocState = { status: "submitted" | "approved" | "rejected"; reason: string; warnings: string[]; checking: boolean };
type Me = { uid: string; phone: string };
type State = { firstName?: string; docs: Record<string, DocState>; requiredApproved: number; requiredTotal: number; complete: boolean };

const KEY = "upload-student";

/** Phone photos are often 4-8 MB; shrink to ~1600 px JPEG so they upload fast on mobile data and stay readable. */
async function shrink(file: File): Promise<Blob> {
  if (file.type === "application/pdf" || !file.type.startsWith("image/")) return file;
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return out && out.size < file.size ? out : file;
  } catch {
    return file; // the server checks the type; an image the browser cannot read goes as is
  }
}

export default function UploadPortal() {
  const [me, setMe] = useState<Me | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null); // doc id being uploaded, or "login"

  const refresh = useCallback(async (who: Me) => {
    const r = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(who) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error ?? "Could not open your documents.");
    setState(j);
  }, []);

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Me | null;
    if (saved) refresh(saved).then(() => setMe(saved)).catch(() => localStorage.removeItem(KEY));
  }, [refresh]);

  // Staff decisions arrive while the page is open.
  useEffect(() => {
    if (!me) return;
    const t = setInterval(() => refresh(me).catch(() => {}), 30_000);
    return () => clearInterval(t);
  }, [me, refresh]);

  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const who = { uid: String(f.get("uid") ?? "").trim().toUpperCase(), phone: String(f.get("phone") ?? "").trim() };
    setBusy("login");
    setError("");
    try {
      await refresh(who);
      localStorage.setItem(KEY, JSON.stringify(who));
      setMe(who);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function upload(doc: string, file: File | undefined) {
    if (!file || !me) return;
    setBusy(doc);
    setError("");
    try {
      const body = new FormData();
      body.set("uid", me.uid);
      body.set("phone", me.phone);
      body.set("doc", doc);
      const small = await shrink(file);
      body.set("file", small, small === file ? file.name : `${doc}.jpg`);
      const r = await fetch("/api/upload", { method: "POST", body });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Upload failed. Try again.");
      setState((s) => ({ ...s, ...j }));
    } catch (err) {
      setError((err as Error).message || "No connection. Check your internet and try again.");
    } finally {
      setBusy(null);
    }
  }

  const control = "control mt-1 block h-11 w-full px-3 text-md";

  if (!me || !state)
    return (
      <>
        <h1>Upload your documents</h1>
        <p className="mt-2 text-ink-2">
          Upload a clear photo of each document. The office checks them online; you come to the window only once everything is
          approved, with the originals.
        </p>
        <form onSubmit={login} className="mt-8 space-y-5" noValidate>
          <div>
            <label htmlFor="uid" className="block text-sm font-medium">UID</label>
            <p className="text-xs text-muted">As printed on your ID card, for example 26ABCD1234.</p>
            <input id="uid" name="uid" required maxLength={10} autoComplete="off" autoCapitalize="characters" spellCheck={false} className={`${control} uppercase`} />
          </div>
          <div>
            <label htmlFor="phone" className="block text-sm font-medium">Mobile number</label>
            <p className="text-xs text-muted">Use the same number every time you open this page.</p>
            <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={14} className={control} />
          </div>
          {error && <p role="alert" className="rounded-input border border-error/40 bg-paper-2 px-3 py-2 text-sm text-error">{error}</p>}
          <button type="submit" className="btn btn--primary h-11 px-6" disabled={busy === "login"}>
            {busy === "login" ? "Opening" : "Continue"}
          </button>
          <p className="text-xs text-muted">Only Registrar Office staff can see your documents. Do not upload your Aadhaar card; show it at the window.</p>
        </form>
      </>
    );

  const pct = Math.round((state.requiredApproved / state.requiredTotal) * 100);
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1>Hello{state.firstName ? `, ${state.firstName}` : ""}</h1>
        <button type="button" className="text-sm text-accent-deep underline underline-offset-2" onClick={() => { localStorage.removeItem(KEY); setMe(null); setState(null); }}>
          Not you?
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">UID <span className="uid">{me.uid}</span></p>

      <section aria-live="polite" className="mt-6 rounded-card border border-rule bg-paper-2 p-5">
        {state.complete ? (
          <>
            <p className="font-medium text-ink">All required documents are approved.</p>
            <p className="mt-1 text-sm text-ink-2">
              Come to the Registrar Office with the originals, your Aadhaar card and passport-size photographs, and hand in your TC and
              migration certificate.
            </p>
            <a href="/queue" className="btn btn--primary mt-4">Take a verification token</a>
          </>
        ) : (
          <>
            <p className="text-sm text-ink-2">
              <b className="text-ink tabular-nums">{state.requiredApproved}</b> of {state.requiredTotal} required documents approved
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-3" aria-hidden>
              <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted">The office usually checks within a working day. Keep this page open or come back later.</p>
          </>
        )}
      </section>

      {error && <p role="alert" className="mt-4 rounded-input border border-error/40 bg-paper-2 px-3 py-2 text-sm text-error">{error}</p>}

      <ul className="mt-6 space-y-3">
        {UPLOAD_DOCS.map((d) => {
          const s = state.docs[d.id];
          const uploading = busy === d.id;
          return (
            <li key={d.id} className="rounded-card border border-rule bg-paper p-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{d.label}</p>
                  <p className="text-xs text-muted">{d.required ? "Required" : "Only if it applies to you"}</p>
                </div>
                <Chip s={s} uploading={uploading} />
              </div>
              {s?.status === "rejected" && <p className="mt-2 text-sm text-error">Upload again: {s.reason}</p>}
              {s?.status === "submitted" && s.warnings.length > 0 && (
                <div className="mt-2 rounded-input bg-paper-2 px-3 py-2 text-sm text-ink-2">
                  <p>Automatic check noticed:</p>
                  <ul className="list-disc pl-5">{s.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                  <p className="mt-1 text-xs text-muted">If it is right, upload a clearer photo. If not, leave it; staff will check.</p>
                </div>
              )}
              {s?.status !== "approved" && (
                <label className={`btn mt-3 ${s ? "btn--quiet border border-rule" : "btn--primary"} ${uploading || busy ? "pointer-events-none opacity-55" : "cursor-pointer"}`}>
                  {uploading ? "Uploading and checking" : s ? "Replace photo" : "Upload photo or PDF"}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="sr-only"
                    disabled={Boolean(busy)}
                    onChange={(e) => { upload(d.id, e.target.files?.[0]); e.target.value = ""; }}
                  />
                </label>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-6 text-xs text-muted">Photo tips: lay the document flat in daylight, fit the whole page in the frame, no shadows or fingers over the text.</p>
    </>
  );
}

function Chip({ s, uploading }: { s?: DocState; uploading: boolean }) {
  const [text, cls] = uploading
    ? ["Uploading", "bg-paper-3 text-ink-2"]
    : !s
      ? ["Not uploaded", "bg-paper-3 text-muted"]
      : s.status === "approved"
        ? ["Approved", "bg-accent-soft text-ink"]
        : s.status === "rejected"
          ? ["Upload again", "bg-paper-3 text-error"]
          : s.checking
            ? ["Checking", "bg-paper-3 text-ink-2"]
            : ["Waiting for office", "bg-paper-3 text-ink-2"];
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${cls}`}>{text}</span>;
}
