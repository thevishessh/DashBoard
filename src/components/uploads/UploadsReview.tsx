"use client";
import { useCallback, useEffect, useState } from "react";
import { docLabel } from "@/config/queue";
import type { UploadRow } from "@/lib/uploads/repo";

type Filter = "review" | "flagged" | "complete" | "all";
type ListItem = { uid: string; name: string; program: string; submitted: number; approved: number; rejected: number; flagged: number; requiredOk: number };
type List = { counts: { students: number; review: number; flagged: number; complete: number }; requiredTotal: number; students: ListItem[] };
type Detail = {
  uid: string; name: string; program: string; institute: string; sheetStatus: string; pendingDocs: string; phone: string;
  uploads: UploadRow[]; missing: string[];
};

const REASONS = ["Photo is unclear", "Page is cut off", "Wrong document", "Name does not match", "Not signed or stamped"];
const FILTERS: { id: Filter; label: string; count: keyof List["counts"] }[] = [
  { id: "review", label: "Needs review", count: "review" },
  { id: "flagged", label: "AI flagged", count: "flagged" },
  { id: "complete", label: "Complete", count: "complete" },
  { id: "all", label: "All", count: "students" },
];

const post = (body: object) =>
  fetch("/api/staff/uploads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => {
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "The change could not be saved.");
  });

/** Staff module: students who uploaded documents, oldest waiting first; each document with what the AI read. */
export default function UploadsReview() {
  const [filter, setFilter] = useState<Filter>("review");
  const [q, setQ] = useState("");
  const [list, setList] = useState<List | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");

  const loadList = useCallback(async () => {
    try {
      const r = await fetch(`/api/staff/uploads?filter=${filter}&q=${encodeURIComponent(q)}`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setList(j);
    } catch (e) {
      setError((e as Error).message || "Uploads could not be loaded.");
    }
  }, [filter, q]);

  const loadDetail = useCallback(async (id: string) => {
    const r = await fetch(`/api/staff/uploads?uid=${encodeURIComponent(id)}`, { cache: "no-store" });
    const j = await r.json();
    if (r.ok) setDetail(j);
    else setError(j.error);
  }, []);

  useEffect(() => {
    const t = setTimeout(loadList, q ? 300 : 0);
    const poll = setInterval(loadList, 20_000);
    return () => { clearTimeout(t); clearInterval(poll); };
  }, [loadList, q]);

  useEffect(() => {
    setDetail(null);
    if (uid) loadDetail(uid);
  }, [uid, loadDetail]);

  async function act(body: object) {
    setError("");
    try {
      await post(body);
    } catch (e) {
      setError((e as Error).message);
    }
    if (uid) await loadDetail(uid);
    loadList();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <section aria-label="Students" className="min-w-0">
        <div role="tablist" aria-label="Show" className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)}
              className={`rounded-input px-3 py-1.5 text-sm ${filter === f.id ? "bg-accent-soft font-medium text-ink" : "text-ink-2 hover:bg-paper-3"}`}>
              {f.label} <span className="tabular-nums text-muted">{list?.counts[f.count] ?? "·"}</span>
            </button>
          ))}
        </div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search UID or name" aria-label="Search UID or name"
          className="control mt-3 block h-10 w-full px-3 text-sm" />
        <ul className="mt-3 divide-y divide-rule rounded-card border border-rule bg-paper">
          {!list ? <li className="p-4 text-sm text-muted">Loading</li>
            : list.students.length === 0 ? <li className="p-4 text-sm text-muted">No students here.</li>
            : list.students.map((s) => (
              <li key={s.uid}>
                <button type="button" onClick={() => setUid(s.uid)} aria-current={uid === s.uid ? "true" : undefined}
                  className={`row-link block w-full px-4 py-3 text-left ${uid === s.uid ? "bg-accent-soft" : ""}`}>
                  <span className="block truncate font-medium">{s.name || "Not in the list"}</span>
                  <span className="uid block text-muted">{s.uid}</span>
                  <span className="mt-1 flex flex-wrap gap-x-3 text-xs text-ink-2">
                    {s.submitted > 0 && <span>{s.submitted} to review</span>}
                    {s.flagged > 0 && <span className="text-error">{s.flagged} flagged</span>}
                    <span className="tabular-nums">{s.requiredOk}/{list.requiredTotal} required approved</span>
                  </span>
                </button>
              </li>
            ))}
        </ul>
        {list && list.students.length === 200 && <p className="mt-2 text-xs text-muted">Showing the first 200. Search to find others.</p>}
      </section>

      <section aria-live="polite" className="min-w-0">
        {error && <p role="alert" className="mb-4 rounded-input border border-error/40 bg-paper-2 px-3 py-2 text-sm text-error">{error}</p>}
        {!uid ? (
          <p className="rounded-card border border-rule bg-paper p-6 text-ink-2">Choose a student on the left. Students flagged by the AI and those waiting longest are at the top.</p>
        ) : !detail ? (
          <p className="text-muted">Loading</p>
        ) : (
          <StudentPanel d={detail} act={act} />
        )}
      </section>
    </div>
  );
}

const norm = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");

function StudentPanel({ d, act }: { d: Detail; act: (b: object) => Promise<void> }) {
  const read = d.uploads.filter((u) => u.ai);
  // A field that reads differently on two documents (e.g. date of birth on 10th vs 12th) is worth a second look.
  const differs = (k: "studentName" | "fatherName" | "dateOfBirth") => new Set(read.map((u) => norm(u.ai![k])).filter(Boolean)).size > 1;
  const clean = d.uploads.filter((u) => u.status === "submitted" && u.aiStatus === "done" && !u.aiFlag);

  return (
    <div className="space-y-6">
      <header className="rounded-card border border-rule bg-paper p-5">
        <h2 className="text-section">{d.name || "Not in the list"}</h2>
        <dl className="mt-3 grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">UID</dt><dd className="uid">{d.uid}</dd>
          <dt className="text-muted">Program</dt><dd>{d.program}</dd>
          <dt className="text-muted">School</dt><dd>{d.institute}</dd>
          <dt className="text-muted">Mobile</dt><dd className="tabular-nums">{d.phone}</dd>
          <dt className="text-muted">Status in sheet</dt><dd>{d.sheetStatus || "None"}</dd>
          {d.pendingDocs && (<><dt className="text-muted">Pending in sheet</dt><dd>{d.pendingDocs}</dd></>)}
        </dl>
        {d.missing.length > 0 && <p className="mt-3 text-sm text-ink-2">Not uploaded yet: {d.missing.map(docLabel).join(", ")}</p>}
        {clean.length > 0 && (
          <button type="button" className="btn btn--primary mt-4" onClick={async () => { for (const u of clean) await act({ id: u.id, action: "approve" }); }}>
            Approve {clean.length} with no AI warnings
          </button>
        )}
      </header>

      {read.length > 1 && (
        <section className="overflow-x-auto rounded-card border border-rule bg-paper p-5">
          <h3 className="text-sm font-medium">What the AI read, side by side</h3>
          <table className="mt-3 w-full min-w-[36rem] text-left text-sm">
            <thead className="text-xs text-muted">
              <tr><th className="py-1 pr-3 font-normal">Document</th><th className="pr-3 font-normal">Name</th><th className="pr-3 font-normal">Father</th><th className="pr-3 font-normal">Date of birth</th><th className="pr-3 font-normal">Roll no.</th><th className="font-normal">Year</th></tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {read.map((u) => (
                <tr key={u.id}>
                  <td className="py-1.5 pr-3">{docLabel(u.doc)}</td>
                  <td className={`pr-3 ${differs("studentName") ? "text-error" : ""}`}>{u.ai!.studentName}</td>
                  <td className={`pr-3 ${differs("fatherName") ? "text-error" : ""}`}>{u.ai!.fatherName}</td>
                  <td className={`pr-3 tabular-nums ${differs("dateOfBirth") ? "text-error" : ""}`}>{u.ai!.dateOfBirth}</td>
                  <td className="pr-3 tabular-nums">{u.ai!.rollNumber}</td>
                  <td className="tabular-nums">{u.ai!.year}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(differs("studentName") || differs("fatherName") || differs("dateOfBirth")) && (
            <p className="mt-2 text-xs text-error">Red columns read differently across documents. Compare them.</p>
          )}
        </section>
      )}

      {d.uploads.map((u) => <DocCard key={`${u.id}-${u.uploadedAt}`} u={u} act={act} />)}
    </div>
  );
}

function DocCard({ u, act }: { u: UploadRow; act: (b: object) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const src = `/api/staff/uploads/file/${u.id}?v=${encodeURIComponent(u.uploadedAt)}`;
  const run = async (b: object) => { setBusy(true); await act(b); setBusy(false); };

  return (
    <article className="grid gap-4 rounded-card border border-rule bg-paper p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <a href={src} target="_blank" rel="noopener" className="block overflow-hidden rounded-input border border-rule bg-paper-2" title="Open full size">
        {u.contentType === "application/pdf"
          ? <object data={src} type="application/pdf" className="h-80 w-full" aria-label={`${docLabel(u.doc)} PDF`}><span className="block p-4 text-sm">Open PDF</span></object>
          // eslint-disable-next-line @next/next/no-img-element -- private, auth-only file; the image optimiser cannot fetch it
          : <img src={src} alt={docLabel(u.doc)} className="max-h-96 w-full object-contain" loading="lazy" />}
      </a>
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="font-medium">{docLabel(u.doc)}</h3>
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${u.status === "approved" ? "bg-accent-soft text-ink" : u.status === "rejected" ? "bg-paper-3 text-error" : "bg-paper-3 text-ink-2"}`}>
            {u.status === "approved" ? "Approved" : u.status === "rejected" ? "Sent back" : "To review"}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted">
          Uploaded {new Date(u.uploadedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
          {u.attempts > 1 && ` · attempt ${u.attempts}`}
          {u.reviewedBy && ` · ${u.status === "approved" ? "approved" : "sent back"} by ${u.reviewedBy}`}
        </p>

        <div className="mt-3 text-sm">
          {u.aiStatus === "done" && u.ai ? (
            u.ai.warnings.length ? (
              <ul className="list-disc space-y-0.5 pl-5 text-error">{u.ai.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            ) : (
              <p className="text-ink-2">AI: looks like a clear {u.ai.docType || docLabel(u.doc)}; name matches records.</p>
            )
          ) : (
            <p className="text-muted">
              {u.aiStatus === "pending" ? "AI check running" : u.aiStatus === "failed" ? "AI check failed (quota or timeout)" : "AI check is off"}
              {u.aiStatus !== "pending" && <button type="button" className="ml-2 text-accent-deep underline underline-offset-2" disabled={busy} onClick={() => run({ id: u.id, action: "ai" })}>Run AI check</button>}
            </p>
          )}
          {u.ai?.issuedBy && <p className="mt-1 text-xs text-muted">Issued by: {u.ai.issuedBy}</p>}
          {u.status === "rejected" && <p className="mt-2 text-ink-2">Reason sent to student: {u.reason}</p>}
        </div>

        {u.status !== "approved" ? (
          <div className="mt-4 space-y-2">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => run({ id: u.id, action: "approve" })}>Approve</button>
            <div className="flex flex-wrap gap-1">
              {REASONS.map((r) => (
                <button key={r} type="button" onClick={() => setReason(r)} className={`rounded-full border px-2.5 py-1 text-xs ${reason === r ? "border-ink text-ink" : "border-rule text-ink-2"}`}>{r}</button>
              ))}
            </div>
            <div className="flex gap-2">
              <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Reason for the student" aria-label="Reason for sending back"
                className="control h-10 min-w-0 flex-1 px-3 text-sm" />
              <button type="button" className="btn btn--quiet border border-rule" disabled={busy || !reason.trim()} onClick={() => run({ id: u.id, action: "reject", reason })}>Send back</button>
            </div>
          </div>
        ) : (
          <button type="button" className="mt-4 text-sm text-accent-deep underline underline-offset-2" disabled={busy}
            onClick={() => { if (confirm("Undo the approval and send this document back?")) { const r = prompt("Reason for the student"); if (r?.trim()) run({ id: u.id, action: "reject", reason: r }); } }}>
            Undo approval
          </button>
        )}
      </div>
    </article>
  );
}
