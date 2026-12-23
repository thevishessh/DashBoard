"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fullCourse } from "@/lib/forms/course";
import { say } from "@/components/mascot/say";
import StatusTiles from "@/components/ui/StatusTiles";
import { STATUS_COLORS } from "@/config/status";
import {
  OVERALL_STATUSES,
  countByOverall,
  filterSubmissions,
  sortSubmissions,
  SUBMISSION_SORTS,
  type SubmissionSort,
  levelOf,
  type DocStatus,
  type OverallStatus,
  type SubmissionDetail,
  type SubmissionDoc,
  type SubmissionFilters,
  type SubmissionSummary,
} from "@/lib/forms/submissions";

type Load<T> = { kind: "idle" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: T };

const NAME_KEY = "registrar.staffName";
const PAGE = 100;
// Pending here means nobody has opened it yet, so it takes the "not checked" colour, as on the Overview.
const FORM_COLORS = { Pending: STATUS_COLORS["Not Verified"], "In Progress": STATUS_COLORS.Pending, Verified: STATUS_COLORS.Verified, Rejected: STATUS_COLORS.Unknown };
const fmtTime = (iso: string) =>
  iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";
const fmtDate = (iso: string) => (iso ? new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }) : "");

async function getJson(url: string, init?: RequestInit) {
  try {
    const res = await fetch(url, { cache: "no-store", ...init });
    const body = await res.json().catch(() => ({}));
    return res.ok ? { ok: true as const, body } : { ok: false as const, message: body.error ?? "Something went wrong. Try again." };
  } catch {
    return { ok: false as const, message: "No connection. Check the network and try again." };
  }
}

// Last list seen, kept while the dashboard is open: reopening the module shows it at once and refreshes quietly.
let lastList: SubmissionSummary[] | null = null;

/** `signedInAs` is the person's own name; without personal sign-in they type it. A new `pick` shows that status and leaves an open student as it is. */
export default function FormSubmissions({ signedInAs = "", pick }: { signedInAs?: string; pick: { status: OverallStatus | "" } }) {
  const [typed, setTyped] = useState("");
  const staff = signedInAs || typed;
  const [list, setList] = useState<Load<SubmissionSummary[]>>(() => (lastList ? { kind: "ready", data: lastList } : { kind: "loading" }));
  const [student, setStudent] = useState<Load<SubmissionDetail>>({ kind: "idle" });
  const [uid, setUid] = useState("");
  const [filters, setFilters] = useState<SubmissionFilters>(pick);
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState(pick);
  if (picked !== pick) {
    setPicked(pick);
    setFilters(pick);
    setLimit(PAGE);
  }
  // An open student sits above the list, so bring the list into view.
  useEffect(() => {
    if (pick.status && document.getElementById("student-head")) document.getElementById("sub-counts")?.scrollIntoView();
  }, [pick]);

  useEffect(() => {
    try {
      setTyped(localStorage.getItem(NAME_KEY) ?? "");
    } catch {}
  }, []);
  const saveStaff = (v: string) => {
    setTyped(v);
    try {
      localStorage.setItem(NAME_KEY, v.trim());
    } catch {}
  };

  const [updating, setUpdating] = useState(false);
  const fetchList = useCallback(async (fresh = false) => {
    if (!lastList) setList({ kind: "loading" });
    setUpdating(true);
    const r = await getJson(`/api/staff/forms${fresh ? "?fresh=1" : ""}`);
    if (r.ok) lastList = r.body.students;
    // A failed quiet refresh keeps the list on screen.
    if (r.ok || !lastList) setList(r.ok ? { kind: "ready", data: r.body.students } : { kind: "error", message: r.message });
    // The saved list is on screen; get the newest from Google behind it.
    if (r.ok && r.body.stale) return fetchList(true);
    setUpdating(false);
  }, []);
  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const openStudent = async (id: string) => {
    const clean = id.replace(/\s+/g, "").toUpperCase();
    if (!clean) return;
    setUid(clean);
    setStudent({ kind: "loading" });
    const r = await getJson(`/api/staff/forms?uid=${encodeURIComponent(clean)}`);
    setStudent(r.ok ? { kind: "ready", data: r.body.student } : { kind: "error", message: r.message });
    if (r.ok) say(r.body.student.status);
    window.scrollTo({ top: 0 });
  };

  // Keep the list in step after a document is checked, without reloading 4,000 rows.
  const onChecked = (s: SubmissionDetail) => {
    setStudent({ kind: "ready", data: s });
    const live = s.documents.filter((d) => d.status !== "Not applicable");
    setList((l) => {
      if (l.kind !== "ready") return l;
      const data = l.data.map((r) => (r.uid === s.uid ? { ...r, status: s.status, verified: live.filter((d) => d.status === "Verified").length, applicable: live.length } : r));
      lastList = data;
      return { kind: "ready", data };
    });
  };

  const rows = list.kind === "ready" ? list.data : [];
  const counts = useMemo(() => countByOverall(rows), [rows]);
  const shown = useMemo(() => sortSubmissions(filterSubmissions(rows, filters), filters.sort), [rows, filters]);
  const courses = useMemo(() => {
    const by = new Map<string, { total: number; branches: Map<string, number> }>();
    for (const r of rows) {
      const c = by.get(r.course) ?? { total: 0, branches: new Map() };
      c.total++;
      if (r.branch) c.branches.set(r.branch, (c.branches.get(r.branch) ?? 0) + 1);
      by.set(r.course, c);
    }
    return [...by].sort((a, b) => b[1].total - a[1].total);
  }, [rows]);
  const set = (k: keyof SubmissionFilters, v: string) => {
    setLimit(PAGE);
    setFilters((f) => ({ ...f, [k]: v }));
  };

  return (
    <div className="space-y-5">
      <div className="panel flex flex-wrap items-end gap-4 p-4 md:p-5">
        {signedInAs ? (
          <p className="min-w-0 text-xs text-muted">
            Saved as Verified By
            <span className="mt-1 flex h-10 items-center text-sm font-medium text-ink">{signedInAs}</span>
          </p>
        ) : (
        <label className="min-w-0 text-xs text-muted">
          Your name (saved as Verified By)
          <input
            className="control mt-1 block w-64 max-w-full px-3"
            value={staff}
            maxLength={60}
            onChange={(e) => saveStaff(e.target.value)}
            placeholder="e.g. Neha Sharma"
            aria-invalid={!staff.trim()}
          />
        </label>
        )}
        <form
          role="search"
          aria-label="Open a student by UID"
          className="flex min-w-0 flex-1 flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            openStudent(uid);
          }}
        >
          <label className="min-w-0 flex-1 text-xs text-muted">
            Student UID
            <input className="control uid mt-1 block w-full px-3" value={uid} onChange={(e) => setUid(e.target.value)} placeholder="26BCS1234" />
          </label>
          <button type="submit" className="btn btn--primary" disabled={!uid.trim() || student.kind === "loading"}>
            {student.kind === "loading" ? "Opening" : "Open student"}
          </button>
        </form>
      </div>

      {student.kind === "loading" && <div aria-busy="true" className="h-48 rounded-card bg-paper-2" />}
      {student.kind === "error" && (
        <div role="alert" className="rounded-card border border-error/40 bg-paper p-4 text-sm text-error">
          {student.message}
        </div>
      )}
      {student.kind === "ready" && (
        <StudentPanel s={student.data} staff={staff.trim()} onChecked={onChecked} onClose={() => setStudent({ kind: "idle" })} />
      )}

      <section aria-labelledby="sub-counts" className="panel min-w-0 p-5 md:p-6">
        <h2 id="sub-counts" className="visually-hidden">
          Submissions by status
        </h2>
        <StatusTiles
          name="Submissions by status"
          active={filters.status ?? ""}
          onPick={(s) => set("status", s)}
          tiles={[{ status: "", label: "Total", value: rows.length }, ...OVERALL_STATUSES.map((s) => ({ status: s, label: s, value: counts[s], color: FORM_COLORS[s] }))]}
        />
      </section>

      <form role="search" aria-label="Filter submissions" onSubmit={(e) => e.preventDefault()} className="panel p-4 md:p-5 grid grid-cols-2 gap-3 md:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,2fr)]">
        <label className="min-w-0 text-xs text-muted">
          Status
          <select className="control mt-1 block w-full pl-2.5 pr-7" value={filters.status ?? ""} onChange={(e) => set("status", e.target.value)}>
            <option value="">All</option>
            {OVERALL_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="min-w-0 text-xs text-muted">
          UG / PG
          <select className="control mt-1 block w-full pl-2.5 pr-7" value={filters.level ?? ""} onChange={(e) => set("level", e.target.value)}>
            <option value="">All</option>
            <option>UG</option>
            <option>PG</option>
          </select>
        </label>
        <label className="col-span-2 min-w-0 text-xs text-muted md:col-span-1">
          Course
          <select className="control mt-1 block w-full truncate pl-2.5 pr-7" value={filters.course ?? ""} onChange={(e) => set("course", e.target.value)}>
            <option value="">All</option>
            {courses.map(([course, c]) =>
              c.branches.size === 0 ? (
                <option key={course} value={course}>
                  {course} ({c.total})
                </option>
              ) : (
                <optgroup key={course} label={course}>
                  <option value={course}>
                    All {course} ({c.total})
                  </option>
                  {[...c.branches]
                    .sort((a, b) => b[1] - a[1])
                    .map(([branch, n]) => (
                      <option key={branch} value={fullCourse({ course, branch })}>
                        {course} {branch} ({n})
                      </option>
                    ))}
                </optgroup>
              ),
            )}
          </select>
        </label>
        <label className="col-span-2 min-w-0 text-xs text-muted md:col-span-1">
          Sort
          <select className="control mt-1 block w-full pl-2.5 pr-7" value={filters.sort ?? "newest"} onChange={(e) => set("sort", e.target.value as SubmissionSort)}>
            {Object.entries(SUBMISSION_SORTS).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2 min-w-0 text-xs text-muted md:col-span-1">
          Search by name or UID
          <input type="search" className="control mt-1 block w-full px-3" value={filters.search ?? ""} onChange={(e) => set("search", e.target.value)} />
        </label>
      </form>

      {list.kind === "loading" && (
        <div aria-busy="true" className="space-y-3">
          <p className="text-sm text-muted">Loading submissions from Google Sheets. This can take a few seconds.</p>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-10 rounded-[4px] bg-paper-2" />
          ))}
        </div>
      )}
      {list.kind === "error" && (
        <div role="alert" className="border-y border-rule py-10 text-center">
          <p className="text-ink">{list.message}</p>
          <button type="button" className="btn btn--quiet mt-3" onClick={() => fetchList()}>
            Try again
          </button>
        </div>
      )}
      {list.kind === "ready" && (
        <section aria-labelledby="sub-head" className="panel min-w-0 p-5 md:p-6">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 id="sub-head" className="text-section">
              All submissions
            </h2>
            <p className="text-sm text-muted">
              {shown.length.toLocaleString("en-IN")} of {rows.length.toLocaleString("en-IN")} shown, {SUBMISSION_SORTS[filters.sort ?? "newest"].toLowerCase()}. Latest submission per UID.
            </p>
            <div className="ml-auto flex flex-wrap gap-2">
              <button type="button" className="btn btn--quiet" onClick={() => fetchList(true)} disabled={updating}>
                {updating ? "Updating" : "Refresh"}
              </button>
              {shown.length > 0 && (
                <a href={`/api/staff/forms?${new URLSearchParams({ ...filters, format: "xlsx" })}`} className="btn btn--primary">
                  Download {filters.status || "all"} (Excel)
                </a>
              )}
            </div>
          </div>
          {shown.length === 0 ? (
            <p className="mt-6 border-y border-rule py-10 text-center text-ink">{rows.length ? "No submissions match these filters." : "No form submissions yet."}</p>
          ) : (
            <div className="mt-3 overflow-x-auto pb-1">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead className="text-xs text-muted">
                  <tr className="border-b border-rule">
                    {["Student", "Course", "UG/PG", "Submitted", "Documents verified", "Status"].map((h) => (
                      <th key={h} scope="col" className="whitespace-nowrap py-2 pr-4 text-left font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, limit).map((r) => (
                    <tr key={r.uid} className="row-link border-b border-rule/70" onClick={() => openStudent(r.uid)}>
                      <th scope="row" className="py-2.5 pr-4 text-left font-normal">
                        <button type="button" className="rounded-[4px] text-left" onClick={(e) => { e.stopPropagation(); openStudent(r.uid); }}>
                          <span className="block font-medium text-ink">{r.name}</span>
                          <span className="uid block text-xs text-muted">
                            {r.uid}
                            {r.submissions > 1 && <span className="font-body">, submitted {r.submissions} times</span>}
                          </span>
                        </button>
                      </th>
                      <td className="py-2.5 pr-4 text-ink-2">{fullCourse(r)}</td>
                      <td className="py-2.5 pr-4 text-ink-2">{levelOf(r.level)}</td>
                      <td className="whitespace-nowrap py-2.5 pr-4 text-ink-2">{fmtDate(r.submittedAt)}</td>
                      <td className="py-2.5 pr-4 tabular-nums text-ink-2">
                        {r.verified} of {r.applicable}
                      </td>
                      <td className="whitespace-nowrap py-2.5">
                        <Badge status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {shown.length > limit && (
                <button type="button" className="btn btn--quiet mt-4" onClick={() => setLimit((n) => n + PAGE)}>
                  Show {Math.min(PAGE, shown.length - limit)} more
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Badge({ status }: { status: DocStatus | SubmissionDetail["status"] }) {
  const cls =
    status === "Verified"
      ? "bg-accent-soft text-accent-deep"
      : status === "Rejected" || status === "Missing"
        ? "border border-error/40 text-error"
        : status === "Not applicable"
          ? "text-muted"
          : status === "In Progress"
            ? "border border-rule text-ink"
            : "bg-paper-2 text-ink-2";
  return <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-pill px-2.5 text-xs font-medium ${cls}`}>{status}</span>;
}

const DETAIL_LABELS: [keyof SubmissionDetail["details"], string][] = [
  ["name", "Full name"],
  ["father", "Father's name"],
  ["mother", "Mother's name"],
  ["dob", "Date of birth"],
  ["gender", "Gender"],
  ["mobile", "Mobile"],
  ["course", "Course"],
  ["branch", "Branch"],
  ["year", "Year of admission"],
  ["level", "UG / PG"],
  ["category", "Category"],
  ["apaar", "APAAR ID"],
];

function StudentPanel({ s, staff, onChecked, onClose }: { s: SubmissionDetail; staff: string; onChecked: (s: SubmissionDetail) => void; onClose: () => void }) {
  return (
    <section aria-labelledby="student-head" className="panel p-4 md:p-6">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id="student-head" className="text-title">
            {s.details.name || s.uid}
          </h2>
          <p className="uid text-sm text-muted">
            {s.uid}
            <span className="font-body">, submitted {fmtTime(s.submittedAt)}</span>
          </p>
        </div>
        <Badge status={s.status} />
        <div className="ml-auto flex gap-2">
          {s.folder && (
            <a href={s.folder} target="_blank" rel="noopener noreferrer" className="btn btn--quiet border border-rule">
              Open Drive folder
            </a>
          )}
          <button type="button" className="btn btn--quiet" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      <dl className="mt-5 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
        {DETAIL_LABELS.map(([k, label]) => (
          <div key={k} className="min-w-0">
            <dt className="text-muted">{label}</dt>
            <dd className="break-words text-ink">{s.details[k] || "Not given"}</dd>
          </div>
        ))}
      </dl>

      {!staff && (
        <p role="alert" className="mt-5 text-sm text-error">
          Enter your name at the top before verifying documents.
        </p>
      )}

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead className="text-xs text-muted">
            <tr className="border-b border-rule">
              {["Document", "File", "Status", "Remarks", ""].map((h, i) => (
                <th key={i} scope="col" className="whitespace-nowrap py-2 pr-4 text-left font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.documents.map((d) => (
              <DocRow key={d.name} uid={s.uid} d={d} staff={staff} onSaved={(doc, status) => onChecked({ ...s, status, documents: s.documents.map((x) => (x.name === doc.name ? doc : x)) })} />
            ))}
          </tbody>
        </table>
      </div>

      {s.older.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm text-ink-2">Old submissions ({s.older.length})</summary>
          <ul className="mt-3 space-y-3 text-sm">
            {s.older.map((o, i) => (
              <li key={i} className="border-l-2 border-rule pl-3">
                <p className="text-ink">
                  <span className="mr-2 inline-flex h-6 items-center rounded-pill bg-paper-2 px-2.5 text-xs text-muted">Old submission</span>
                  {fmtTime(o.submittedAt)}
                </p>
                <p className="mt-1 text-ink-2">
                  {o.documents.flatMap((d) =>
                    d.files.map((f) => (
                      <a key={f.id} href={f.url} target="_blank" rel="noopener noreferrer" className="mr-3 underline underline-offset-2">
                        {d.name}
                      </a>
                    )),
                  )}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function DocRow({ uid, d, staff, onSaved }: { uid: string; d: SubmissionDoc; staff: string; onSaved: (d: SubmissionDoc, overall: SubmissionDetail["status"]) => void }) {
  const [remarks, setRemarks] = useState(d.remarks);
  const [saving, setSaving] = useState<"" | "Verified" | "Rejected">("");
  const [error, setError] = useState("");
  const checkable = d.files.length > 0;

  async function save(status: "Verified" | "Rejected") {
    if (status === "Rejected" && !remarks.trim()) return setError("Write why it is rejected.");
    setError("");
    setSaving(status);
    const r = await getJson("/api/staff/forms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid, document: d.name, status, remarks, staff, files: d.files.map((f) => f.id) }),
    });
    setSaving("");
    if (!r.ok) return setError(r.message);
    say(status);
    onSaved({ ...d, ...r.body.document }, r.body.status);
  }

  return (
    <tr className="border-b border-rule/70 align-top">
      <th scope="row" className="py-2.5 pr-4 text-left font-medium text-ink">
        {d.name}
      </th>
      <td className="py-2.5 pr-4">
        {d.files.map((f, i) => (
          <a key={f.id} href={f.url} target="_blank" rel="noopener noreferrer" title={f.name} className="btn btn--quiet mr-1 mb-1 h-8 border border-rule px-3 text-xs">
            View{d.files.length > 1 ? ` ${i + 1}` : ""}
          </a>
        ))}
      </td>
      <td className="py-2.5 pr-4">
        <Badge status={d.status} />
        {d.verifiedBy && (
          <span className="mt-1 block text-xs text-muted">
            {d.verifiedBy}, {fmtDate(d.verifiedOn)}
          </span>
        )}
      </td>
      <td className="py-2.5 pr-4">
        {checkable && (
          <input
            className="control block w-full min-w-[14rem] px-3 text-sm"
            value={remarks}
            maxLength={500}
            onChange={(e) => setRemarks(e.target.value)}
            aria-label={`Remarks for ${d.name}`}
            placeholder="Remarks"
          />
        )}
        {error && (
          <p role="alert" className="mt-1 text-xs text-error">
            {error}
          </p>
        )}
      </td>
      <td className="whitespace-nowrap py-2.5">
        {checkable && (
          <>
            <button type="button" className="btn btn--primary mr-2 h-8 px-3 text-xs" disabled={!staff || !!saving} onClick={() => save("Verified")}>
              {saving === "Verified" ? "Saving" : "Verify"}
            </button>
            <button type="button" className="btn btn--quiet h-8 border border-error/40 px-3 text-xs text-error" disabled={!staff || !!saving} onClick={() => save("Rejected")}>
              {saving === "Rejected" ? "Saving" : "Reject"}
            </button>
          </>
        )}
      </td>
    </tr>
  );
}
