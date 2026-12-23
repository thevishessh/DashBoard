"use client";
import { useEffect, useMemo, useState } from "react";
import { REQUEST_COLORS, STATUS_COLORS } from "@/config/status";
import type { StudentRow } from "@/lib/data/types";
import { bySchool, dailyVerified, kpis, missingDocuments, verifiedRate, weeklyVerified, type Filters } from "@/lib/metrics";
import type { RequestRow } from "@/lib/requests/repo";
import { complaintStats } from "@/lib/requests/inbox";
import { byProgramme, countCards, type IdCard } from "@/lib/idcards/cards";
import { fullCourse } from "@/lib/forms/course";
import { countByOverall, type SubmissionSummary } from "@/lib/forms/submissions";
import CountUp from "@/components/ui/CountUp";
import Ring, { type Part } from "@/components/ui/Ring";
import StatusBar from "@/components/ui/StatusBar";
import Trend from "@/components/ui/Trend";

type Open = (view: "verification" | "complaints" | "id-cards" | "forms", pick?: string | Filters) => void;
type Load<T> = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; rows: T[] };

const TREND_DAYS = 45;
const DONE = STATUS_COLORS.Verified;
const ACTIVE = STATUS_COLORS.Pending;
const REST = STATUS_COLORS["Not Verified"];
const ALERT = STATUS_COLORS.Unknown;

const n = (v: number) => v.toLocaleString("en-IN");
/** Whole per cent; one decimal under 10, so 2 of 748 does not read as 0%. */
const pct = (v: number, total: number) => (total ? Number(((v / total) * 100).toFixed(v / total < 0.1 ? 1 : 0)) : 0);

/** The home screen: verification first, then where it stands by school, then one panel for each other module. */
export default function OverviewHome({ students, onOpen }: { students: StudentRow[]; onOpen: Open }) {
  return (
    <div className="grid grid-cols-1 gap-5">
      <VerificationPanel students={students} onOpen={onOpen} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <SchoolsPanel students={students} onOpen={onOpen} />
        <DocumentsPanel students={students} />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        <FormsPanel onOpen={onOpen} />
        <ComplaintsPanel onOpen={onOpen} />
        <IdCardsPanel onOpen={onOpen} />
      </div>
    </div>
  );
}

function Panel({ id, title, sub, button, primary = false, onOpen, lit = false, className = "", children }: { id: string; title: string; sub: string; button?: string; primary?: boolean; onOpen?: () => void; lit?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-head`} className={`panel flex min-w-0 flex-col p-5 md:p-6 ${lit ? "panel--lit" : ""} ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          <h2 id={`${id}-head`} className="text-lg">
            {title}
          </h2>
          <p className="mt-1.5 text-sm text-muted">{sub}</p>
        </div>
        {button && (
          <button type="button" className={`btn shrink-0 ${primary ? "btn--primary" : ""}`} onClick={onOpen}>
            {button}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

function Swatch({ color }: { color: string }) {
  return <span aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: color }} />;
}

function VerificationPanel({ students, onOpen }: { students: StudentRow[]; onOpen: Open }) {
  const k = useMemo(() => kpis(students), [students]);
  const week = useMemo(() => weeklyVerified(students), [students]);
  const trend = useMemo(() => dailyVerified(students, TREND_DAYS), [students]);
  const review = k.counts.Unknown + k.counts.Blank;
  const figures: (Part & { note: string; pick: Filters })[] = [
    { key: "Verified", label: "Verified", value: k.counts.Verified, color: DONE, note: `${week.thisWeek} this week, ${week.lastWeek} last week`, pick: { status: "Verified" } },
    { key: "Pending", label: "Pending", value: k.counts.Pending, color: ACTIVE, note: "Documents in, check not finished", pick: { status: "Pending" } },
    { key: "Not Verified", label: "Not verified", value: k.counts["Not Verified"], color: REST, note: "Not checked yet", pick: { status: "Not Verified" } },
    { key: "Needs review", label: "Needs review", value: review, color: ALERT, note: "No status, or an unknown word", pick: { status: k.counts.Blank >= k.counts.Unknown ? "Blank" : "Unknown" } },
  ];

  return (
    <Panel id="ov-verification" lit title="Document verification" sub="Student documents checked by the office, from the verification Sheet" button="Open verification" primary onOpen={() => onOpen("verification")}>
      <div className="mt-6 grid grid-cols-1 items-center gap-8 lg:grid-cols-[260px_minmax(0,1fr)] xl:gap-12">
        <Ring parts={figures} name="Students by verification status" className="mx-auto w-full max-w-[260px]">
          <p className="font-display text-[3.25rem] font-semibold leading-none tabular-nums">{k.percent.Verified}%</p>
          <p className="mt-2 text-sm text-ink-2">verified</p>
          <p className="mt-1 text-sm text-muted" data-kpi="Total">
            of <span className="kpi-value text-ink">{n(k.total)}</span> students
          </p>
        </Ring>
        <div className="min-w-0">
          <ul className="grid grid-cols-2 gap-x-4 gap-y-3 xl:grid-cols-4">
            {figures.map((f) => (
              <li key={f.key}>
                <button type="button" onClick={() => onOpen("verification", f.pick)} className="row-link -mx-2 block w-[calc(100%+1rem)] rounded-input px-2 py-1.5 text-left">
                  <span className="flex items-center gap-2 text-sm text-ink-2">
                    <Swatch color={f.color} />
                    {f.label}
                  </span>
                  <span className="mt-1.5 block font-display text-[2.25rem] font-semibold leading-none tabular-nums" data-kpi={f.key}>
                    <span className="kpi-value">
                      <CountUp value={f.value} />
                    </span>
                  </span>
                  <span className="mt-1.5 block text-xs text-muted">{f.note}</span>
                </button>
              </li>
            ))}
          </ul>
          <h3 className="mt-6 mb-2 max-w-none text-sm">
            Students verified so far, last {TREND_DAYS} days
            {trend.undated > 0 && <span className="font-body text-muted">, without {n(trend.undated)} that have no date in the Sheet</span>}
          </h3>
          <Trend points={trend.series.map((p) => ({ date: p.date, value: p.total, added: p.verified }))} name="Students verified so far, by day" unit="verified" />
        </div>
      </div>
    </Panel>
  );
}

function SchoolsPanel({ students, onOpen }: { students: StudentRow[]; onOpen: Open }) {
  const schools = useMemo(() => bySchool(students).sort((a, b) => verifiedRate(b) - verifiedRate(a) || b.total - a.total), [students]);
  return (
    <Panel id="ov-schools" title="Verification by school" sub="Highest share verified first. Choose a school to see its students.">
      <ul className="mt-4 grid grow auto-rows-fr">
        {schools.map((s) => (
          <li key={s.group} className="grid">
            <button
              type="button"
              onClick={() => onOpen("verification", { institute: s.group })}
              className="row-link -mx-2 grid grid-cols-[minmax(0,1fr)_auto_3.25rem] items-center gap-x-4 gap-y-1.5 rounded-input px-2 py-1.5 text-left text-sm md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_5.5rem_3.25rem]"
            >
              <span className="truncate text-ink-2" title={s.group}>
                {s.group}
              </span>
              <span className="max-md:order-last max-md:col-span-3">
                <StatusBar counts={s} total={s.total} />
              </span>
              <span className="text-right tabular-nums text-muted">
                {n(s.Verified)} of {n(s.total)}
              </span>
              <span className="text-right font-display font-semibold tabular-nums text-ink">{verifiedRate(s)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function DocumentsPanel({ students }: { students: StudentRow[] }) {
  const docs = useMemo(() => missingDocuments(students).slice(0, 10), [students]);
  return (
    <Panel id="ov-documents" title="Documents holding students back" sub="Students not verified yet, by the document they still owe">
      {docs.length === 0 ? <p className="mt-5 text-sm text-ink-2">No pending documents are noted in the Sheet.</p> : <Bars rows={docs.map((d) => ({ name: d.doc, value: d.students }))} color={ACTIVE} />}
    </Panel>
  );
}

/** Ranked amounts on one scale, the figure beside each bar. */
function Bars({ rows, color }: { rows: { name: string; value: number }[]; color: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="mt-4 grid grow auto-rows-fr gap-y-2 text-sm">
      {rows.map((r) => (
        <li key={r.name} className="grid content-center gap-1.5">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-ink-2" title={r.name}>
              {r.name}
            </span>
            <span className="font-display font-semibold tabular-nums text-ink">{n(r.value)}</span>
          </span>
          <span aria-hidden="true" className="block h-1.5 rounded-[3px] bg-paper-3">
            <span className="block h-full rounded-[3px]" style={{ width: `${(r.value / max) * 100}%`, backgroundColor: color }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function useStaffRows<T>(url: string, field: string, failed: string): Load<T> {
  const [load, setLoad] = useState<Load<T>>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    const read = async (fresh: boolean) => {
      const res = await fetch(fresh ? `${url}?fresh=1` : url, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!live) return;
      if (res.ok) setLoad({ kind: "ready", rows: body[field] ?? [] });
      else if (!fresh) setLoad({ kind: "error", message: body.error ?? failed });
      // A saved list is on screen; get the newest behind it. If that fails, the saved one stays.
      if (res.ok && body.stale && !fresh) read(true).catch(() => {});
    };
    read(false).catch(() => live && setLoad({ kind: "error", message: `No connection. ${failed}` }));
    return () => {
      live = false;
    };
  }, [url, field, failed]);
  return load;
}

type ModuleProps = {
  id: string;
  title: string;
  sub: string;
  load: Load<unknown>;
  empty: React.ReactNode;
  /** The done part first; the ring's headline is its share, or that of `done`. */
  parts: (Part & { open: () => void })[];
  total: string;
  done?: { value: number; label: string };
  /** Takes a full row while the module panels sit two across. */
  wide?: boolean;
  onOpen: () => void;
  foot: React.ReactNode;
};

/** One module: its ring, its four figures (each opens the module) and what to look at next. */
function ModulePanel({ id, title, sub, load, empty, parts, total, done = parts[0], wide = false, onOpen, foot }: ModuleProps) {
  const sum = parts.reduce((s, p) => s + p.value, 0);
  return (
    <Panel id={id} title={title} sub={sub} button="Open" onOpen={onOpen} className={wide ? "lg:max-2xl:col-span-2" : ""}>
      {load.kind === "loading" && (
        <div aria-busy="true" className="mt-5 grid grid-cols-[140px_minmax(0,1fr)] items-center gap-6">
          <div className="aspect-square rounded-full border-[10px] border-paper-3" />
          <div className="space-y-3">
            {parts.map((p) => (
              <div key={p.key} className="h-7 rounded-[6px] bg-paper-2" />
            ))}
          </div>
        </div>
      )}
      {load.kind === "error" && (
        <p role="alert" className="mt-5 text-sm text-error">
          {load.message}
        </p>
      )}
      {load.kind === "ready" && sum === 0 && <div className="mt-5 text-sm text-ink-2">{empty}</div>}
      {load.kind === "ready" && sum > 0 && (
        <div className={`flex grow flex-col ${wide ? "lg:max-2xl:grid lg:max-2xl:grid-cols-2 lg:max-2xl:gap-x-11" : ""}`}>
          <div className="mt-5 grid grid-cols-[124px_minmax(0,1fr)] items-center gap-5 sm:grid-cols-[148px_minmax(0,1fr)] sm:gap-7">
            <Ring parts={parts} name={title}>
              <p className="font-display text-[1.75rem] font-semibold leading-none tabular-nums">{pct(done.value, sum)}%</p>
              <p className="mt-1 text-xs text-muted">{done.label.toLowerCase()}</p>
            </Ring>
            <ul className="min-w-0 divide-y divide-rule">
              {parts.map((p) => (
                <li key={p.key}>
                  <button type="button" onClick={p.open} className="row-link flex w-full items-center gap-2.5 rounded-[6px] px-1 py-2 text-left text-sm">
                    <Swatch color={p.color} />
                    <span className="min-w-0 flex-1 truncate text-ink-2">{p.label}</span>
                    <span className="font-display text-lg font-semibold leading-none tabular-nums text-ink" data-kpi={p.key}>
                      <CountUp value={p.value} />
                    </span>
                  </button>
                </li>
              ))}
              <li className="flex justify-between px-1 py-2 text-sm text-muted">
                <span>{total}</span>
                <span className="tabular-nums">{n(sum)}</span>
              </li>
            </ul>
          </div>
          <div className={`mt-5 flex grow flex-col border-t border-rule pt-4 ${wide ? "lg:max-2xl:border-t-0 lg:max-2xl:pt-0" : ""}`}>{foot}</div>
        </div>
      )}
    </Panel>
  );
}

function FormsPanel({ onOpen }: { onOpen: Open }) {
  const load = useStaffRows<SubmissionSummary>("/api/staff/forms", "students", "Form submissions could not be loaded.");
  const rows = useMemo(() => (load.kind === "ready" ? load.rows : []), [load]);
  const c = useMemo(() => countByOverall(rows), [rows]);
  const courses = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) if (r.status !== "Verified") m.set(fullCourse(r), (m.get(fullCourse(r)) ?? 0) + 1);
    return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 4);
  }, [rows]);
  const open = () => onOpen("forms");
  return (
    <ModulePanel
      id="ov-forms"
      title="Form submissions"
      sub="Documents uploaded through the Google Form"
      load={load}
      empty="No form submissions yet."
      onOpen={open}
      total="Students who submitted"
      parts={[
        { key: "forms-verified", label: "Verified", value: c.Verified, color: DONE, open },
        { key: "forms-progress", label: "In progress", value: c["In Progress"], color: ACTIVE, open },
        { key: "forms-pending", label: "Not checked yet", value: c.Pending, color: REST, open },
        { key: "forms-rejected", label: "Rejected", value: c.Rejected, color: ALERT, open },
      ]}
      foot={
        <>
          <h3 className="text-sm">Most left to check, by course</h3>
          <Bars rows={courses} color={REST} />
        </>
      }
    />
  );
}

function ComplaintsPanel({ onOpen }: { onOpen: Open }) {
  const load = useStaffRows<RequestRow>("/api/staff/requests", "requests", "Requests could not be loaded.");
  const s = useMemo(() => complaintStats(load.kind === "ready" ? load.rows : []), [load]);
  const go = (st?: string) => () => onOpen("complaints", st);
  const waiting = s.byCategory.filter((c) => c.open > 0).sort((a, b) => b.open - a.open).slice(0, 4);
  return (
    <ModulePanel
      id="ov-complaints"
      title="Complaints and requests"
      sub="Raised by students through the QR form"
      load={load}
      empty={
        <>
          No requests yet. Put the{" "}
          <a href="/qr" className="text-accent-deep underline">
            QR poster
          </a>{" "}
          where students can scan it.
        </>
      }
      onOpen={go()}
      total={`All requests, ${s.lastWeek} in the last 7 days`}
      done={{ value: s.byStatus.Resolved + s.byStatus.Closed, label: "Answered" }}
      parts={[
        { key: "Resolved", label: "Resolved", value: s.byStatus.Resolved, color: REQUEST_COLORS.Resolved, open: go("Resolved") },
        { key: "Closed", label: "Closed", value: s.byStatus.Closed, color: REQUEST_COLORS.Closed, open: go("Closed") },
        { key: "In progress", label: "In progress", value: s.byStatus["In progress"], color: REQUEST_COLORS["In progress"], open: go("In progress") },
        { key: "Open", label: "Open", value: s.byStatus.Open, color: REQUEST_COLORS.Open, open: go("Open") },
      ]}
      foot={
        <>
          <h3 className="max-w-none text-sm">
            {s.waitingOver3Days > 0
              ? `${s.waitingOver3Days} waiting more than 3 days, the oldest for ${s.oldestOpenDays} days`
              : waiting.length
                ? "Nothing has waited more than 3 days"
                : "Every request has been answered"}
          </h3>
          {waiting.length > 0 && <Bars rows={waiting.map((c) => ({ name: c.category, value: c.open }))} color={ALERT} />}
        </>
      }
    />
  );
}

function IdCardsPanel({ onOpen }: { onOpen: Open }) {
  const load = useStaffRows<IdCard>("/api/staff/id-cards", "cards", "ID cards could not be loaded.");
  const cards = useMemo(() => (load.kind === "ready" ? load.rows : []), [load]);
  const c = useMemo(() => countCards(cards), [cards]);
  const toPrint = useMemo(() => byProgramme(cards).filter((p) => p.notPrinted > 0).slice(0, 4), [cards]);
  const open = () => onOpen("id-cards");
  return (
    <ModulePanel
      id="ov-id-cards"
      title="ID cards"
      sub="Printing and delivery, from the ID card Sheet"
      load={load}
      empty="No ID card data yet. It arrives from the ID card Sheet within 5 minutes."
      onOpen={open}
      total="All ID cards"
      wide
      parts={[
        { key: "delivered", label: "Delivered", value: c.delivered, color: DONE, open },
        { key: "printed", label: "Printed, not delivered", value: c.printed, color: ACTIVE, open },
        { key: "notPrinted", label: "Not printed", value: c.notPrinted, color: REST, open },
      ]}
      foot={
        toPrint.length > 0 ? (
          <>
            <h3 className="text-sm">Most cards still to print, by programme</h3>
            <Bars rows={toPrint.map((p) => ({ name: p.programme, value: p.notPrinted }))} color={REST} />
          </>
        ) : (
          <h3 className="text-sm">Every card is printed</h3>
        )
      }
    />
  );
}
