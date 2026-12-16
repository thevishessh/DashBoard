"use client";
import { useEffect, useMemo, useState } from "react";
import { STATUS_LABELS } from "@/config/status";
import type { StudentRow } from "@/lib/data/types";
import { bySchool, kpis, weeklyVerified } from "@/lib/metrics";
import type { RequestRow } from "@/lib/requests/repo";
import { complaintStats } from "@/lib/requests/inbox";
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
    <div className="grid grid-cols-1 gap-8">
      <VerificationPanel students={students} onOpen={onOpen} />
      <ComplaintsPanel onOpen={onOpen} />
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
        <span className="kpi-value">{value.toLocaleString("en-IN")}</span>
      </dd>
    </div>
  );
}

function VerificationPanel({ students, onOpen }: { students: StudentRow[]; onOpen: (v: "verification", s?: string) => void }) {
  const k = useMemo(() => kpis(students), [students]);
  const week = useMemo(() => weeklyVerified(students), [students]);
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
      <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
        <p className="font-display text-[4.5rem] font-semibold leading-[0.9] tracking-[-0.035em] tabular-nums text-ink" data-kpi="Verified">
          <span className="kpi-value">{k.counts.Verified.toLocaleString("en-IN")}</span>
        </p>
        <p className="pb-1 text-ink-2">
          verified of <b className="font-medium tabular-nums text-ink" data-kpi="Total"><span className="kpi-value">{k.total.toLocaleString("en-IN")}</span></b> students,{" "}
          <span className="tabular-nums">{k.percent.Verified}%</span>
        </p>
      </div>
      <p className="mt-2 text-sm text-ink-2" data-week={week.thisWeek}>
        <b className="font-medium text-ink">{week.thisWeek}</b> newly verified this week (last week {week.lastWeek})
      </p>
      <div className="mt-5">
        <StatusBar counts={k.counts} total={k.total} thick />
      </div>

      <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-rule pt-5">
        <Figure value={k.counts.Pending} label={STATUS_LABELS.Pending} kpi="Pending" />
        <Figure value={k.counts["Not Verified"]} label={STATUS_LABELS["Not Verified"]} kpi="Not Verified" />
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
              {awaiting.toLocaleString("en-IN")}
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
