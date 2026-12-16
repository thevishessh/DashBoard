"use client";
import { useEffect, useMemo, useState } from "react";
import { STATUS_LABELS } from "@/config/status";
import type { StudentRow } from "@/lib/data/types";
import { bySchool, kpis, weeklyVerified } from "@/lib/metrics";
import type { RequestRow } from "@/lib/requests/repo";
import { complaintStats } from "@/lib/requests/inbox";
import CountUp from "./CountUp";
import StatusBar from "./StatusBar";

type Load = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; rows: RequestRow[] };

/** The home screen: one panel per module with the numbers that need attention. Details live inside each module. */
export default function OverviewHome({
  students,
  onOpen,
}: {
  students: StudentRow[];
  onOpen: (view: "verification" | "complaints", status?: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4">
      <StatCards students={students} onOpen={onOpen} />
      <VerificationPanel students={students} onOpen={onOpen} />
      <ComplaintsPanel onOpen={onOpen} />
    </div>
  );
}

/** The four headline counts as cards; the total sits on the green hero card. Each arrow opens the verification module. */
function StatCards({ students, onOpen }: { students: StudentRow[]; onOpen: (v: "verification") => void }) {
  const k = useMemo(() => kpis(students), [students]);
  const week = useMemo(() => weeklyVerified(students), [students]);
  const cards = [
    { kpi: "Total", title: "Total students", value: k.total, note: `${k.percent.Verified}% verified so far`, hero: true },
    { kpi: "Verified", title: STATUS_LABELS.Verified, value: k.counts.Verified, note: `${week.thisWeek} this week, ${week.lastWeek} last week` },
    { kpi: "Pending", title: STATUS_LABELS.Pending, value: k.counts.Pending, note: "Documents in, check not finished" },
    { kpi: "Not Verified", title: STATUS_LABELS["Not Verified"], value: k.counts["Not Verified"], note: "Not checked yet" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
      {cards.map((c) => (
        <article key={c.kpi} className={`panel lift flex min-h-[150px] min-w-0 flex-col p-[18px] sm:p-5 xl:min-h-[164px] ${c.hero ? "panel--hero" : ""}`}>
          <div className="flex items-start justify-between gap-2.5">
            <h2 className="text-[14.5px] font-medium tracking-[-0.015em] sm:text-[16.5px]">{c.title}</h2>
            <button
              type="button"
              onClick={() => onOpen("verification")}
              aria-label={`Open document verification from ${c.title}`}
              className={`grid size-[30px] shrink-0 place-items-center rounded-full transition-transform duration-300 hover:rotate-45 sm:size-[38px] ${
                c.hero ? "bg-accent-ink text-accent-deep" : "shadow-[inset_0_0_0_1.5px_currentColor]"
              }`}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 sm:size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 17 17 7M7 7h10v10" />
              </svg>
            </button>
          </div>
          <p className="mt-auto mb-2 pt-3 text-[40px] font-semibold leading-none tracking-[-0.04em] tabular-nums sm:text-[48px]" data-kpi={c.kpi}>
            <span className="kpi-value"><CountUp value={c.value} /></span>
          </p>
          <p className={`text-[11.5px] sm:text-[13px] ${c.hero ? "text-accent-wash" : "text-muted"}`}>{c.note}</p>
        </article>
      ))}
    </div>
  );
}

function Panel({ id, title, action, children }: { id: string; title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-head`} className="min-w-0 panel p-5 md:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${id}-head`} className="text-section">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Figure({ value, label, kpi }: { value: number; label: string; kpi?: string }) {
  return (
    <div className="min-w-0">
      <dt className="font-display text-sm font-medium text-muted">{label}</dt>
      <dd className="mt-1 font-display text-[2rem] font-semibold leading-none tracking-[-0.028em] tabular-nums" data-kpi={kpi}>
        <span className="kpi-value"><CountUp value={value} /></span>
      </dd>
    </div>
  );
}

function VerificationPanel({ students, onOpen }: { students: StudentRow[]; onOpen: (v: "verification", s?: string) => void }) {
  const k = useMemo(() => kpis(students), [students]);
  const mostPending = useMemo(
    () =>
      bySchool(students)
        .filter((s) => s.Pending > 0)
        .sort((a, b) => b.Pending - a.Pending)
        .slice(0, 3),
    [students],
  );

  return (
    <Panel
      id="ov-verification"
      title="Document verification"
      action={
        <button type="button" className="btn btn--primary whitespace-nowrap" onClick={() => onOpen("verification")}>
          Open document verification
        </button>
      }
    >
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-12">
      <div className="min-w-0">
      <div>
        <StatusBar counts={k.counts} total={k.total} thick />
      </div>
      <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-rule pt-5">
        <Figure value={k.counts.Unknown + k.counts.Blank} label="Needs review" kpi="Needs review" />
      </dl>
      </div>

      {mostPending.length > 0 && (
        <div className="min-w-0 lg:border-l lg:border-rule lg:pl-12">
          <h3 className="font-display text-sm font-medium text-muted">Most pending, by school</h3>
          <ul className="mt-3 divide-y divide-rule border-y border-rule text-sm">
            {mostPending.map((s) => (
              <li key={s.group} className="flex items-baseline gap-3 py-3">
                <span className="min-w-0 flex-1 truncate text-ink-2" title={s.group}>
                  {s.group}
                </span>
                <span className="font-display text-lg font-semibold tabular-nums text-ink">{s.Pending}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      </div>
    </Panel>
  );
}

function ComplaintsPanel({ onOpen }: { onOpen: (v: "complaints", s?: string) => void }) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });

  useEffect(() => {
    let live = true;
    fetch("/api/staff/requests", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!live) return;
        if (!res.ok) setLoad({ kind: "error", message: body.error ?? "Requests could not be loaded." });
        else setLoad({ kind: "ready", rows: body.requests });
      })
      .catch(() => live && setLoad({ kind: "error", message: "No connection to the requests database." }));
    return () => {
      live = false;
    };
  }, []);

  const s = useMemo(() => (load.kind === "ready" ? complaintStats(load.rows) : null), [load]);
  const awaiting = s ? s.byStatus.Open + s.byStatus["In progress"] : 0;

  return (
    <Panel
      id="ov-complaints"
      title="Complaints and requests"
      action={
        load.kind !== "loading" && !(s && s.total === 0) ? (
          <button type="button" className="btn whitespace-nowrap" onClick={() => onOpen("complaints")}>
            Open complaints and requests
          </button>
        ) : undefined
      }
    >
      {load.kind === "loading" && (
        <div aria-busy="true" className="mt-4 space-y-3">
          <div className="h-12 w-32 rounded-input bg-paper-2" />
          <div className="h-5 rounded-[3px] bg-paper-2" />
          <div className="h-24 rounded-input bg-paper-2" />
        </div>
      )}

      {load.kind === "error" && (
        <p role="alert" className="mt-4 text-sm text-error">
          {load.message}
        </p>
      )}

      {s && s.total === 0 && (
        <div className="mt-4">
          <p className="text-ink">No requests yet.</p>
          <p className="mt-1 text-sm text-muted">Print the QR poster and put it where students can scan it.</p>
          <a href="/qr" className="btn btn--quiet mt-4">
            Open the QR poster
          </a>
        </div>
      )}

      {s && s.total > 0 && (
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-12">
          <div className="min-w-0">
          <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
            <p className="font-display text-[3rem] font-semibold leading-none tracking-[-0.035em] tabular-nums" data-complaints="awaiting">
              <CountUp value={awaiting} />
            </p>
            <p className="pb-1 text-ink-2">
              awaiting action, <span className="tabular-nums">{s.lastWeek}</span> raised in the last 7 days
            </p>
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-rule pt-5 sm:grid-cols-4">
            {(["Open", "In progress", "Resolved", "Closed"] as const).map((st) => (
              <div key={st} className="min-w-0">
                <dt className="font-display text-sm font-medium text-muted">{st}</dt>
                <dd>
                  <button
                    type="button"
                    onClick={() => onOpen("complaints", st)}
                    className="mt-1 rounded-[4px] font-display text-[2rem] font-semibold leading-none tracking-[-0.028em] tabular-nums underline decoration-rule-2 decoration-1 underline-offset-[0.2em] transition-colors hover:text-accent-deep hover:decoration-accent"
                    data-complaints={st}
                    aria-label={`${st}: ${s.byStatus[st]} requests. Open the list`}
                  >
                    {s.byStatus[st].toLocaleString("en-IN")}
                  </button>
                </dd>
              </div>
            ))}
          </dl>

          <p className="mt-4 text-sm text-ink-2">
            {s.waitingOver3Days > 0 ? (
              <>
                <b className="font-medium text-ink">{s.waitingOver3Days}</b> waiting more than 3 days, the oldest for{" "}
                <b className="font-medium text-ink">{s.oldestOpenDays} days</b>.
              </>
            ) : awaiting > 0 ? (
              "Nothing has waited more than 3 days."
            ) : (
              "Every request has been answered."
            )}
          </p>
          </div>

          <div className="min-w-0 lg:border-l lg:border-rule lg:pl-12">
            <h3 className="font-display text-sm font-medium text-muted">By category</h3>
            <table className="mt-2 w-full border-collapse text-sm">
              <thead className="text-xs text-muted">
                <tr className="border-b border-rule">
                  <th scope="col" className="py-1.5 text-left font-medium">Category</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Awaiting</th>
                  <th scope="col" className="py-1.5 pl-4 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {s.byCategory.slice(0, 5).map((c) => (
                  <tr key={c.category} className="border-b border-rule/70">
                    <th scope="row" className="py-2 text-left font-normal text-ink-2">{c.category}</th>
                    <td className="py-2 text-right font-medium tabular-nums text-ink">{c.open}</td>
                    <td className="py-2 pl-4 text-right tabular-nums text-ink-2">{c.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </Panel>
  );
}
