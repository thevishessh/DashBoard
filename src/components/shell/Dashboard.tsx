"use client";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { ModuleId } from "@/config/modules";
import type { RequestStatus } from "@/config/requests";
import type { StatusBucket } from "@/config/status";
import { withCheckDates, type StatusEvent } from "@/lib/activity";
import type { Staff } from "@/lib/auth/staff";
import type { OverallStatus } from "@/lib/forms/submissions";
import type { LoadAudit, StudentRow } from "@/lib/data/types";
import {
  applyFilters,
  byFeeStatus,
  bySchool,
  facetedOptions,
  groupByStatus,
  kpis,
  pruneFilters,
  statusNews,
  unrecognisedWords,
  type Filters,
} from "@/lib/metrics";
import { toQuery, type VerificationTab } from "@/lib/urlState";
import ComplaintsInbox from "@/components/requests/ComplaintsInbox";
import DailyProgress from "@/components/verification/DailyProgress";
import DataQualityNote from "@/components/verification/DataQualityNote";
import PendingDocuments from "@/components/verification/PendingDocuments";
import QueueDesk from "@/components/queue/QueueDesk";
import FormSubmissions from "@/components/forms/FormSubmissions";
import MyProfile from "@/components/profile/MyProfile";
import IdCards from "@/components/idcards/IdCards";
import FilterBar from "@/components/verification/FilterBar";
import Mascot from "@/components/mascot/Mascot";
import { say } from "@/components/mascot/say";
import OverviewHome from "@/components/overview/OverviewHome";
import LiveUpdates from "@/components/shell/LiveUpdates";
import Sidebar from "@/components/shell/Sidebar";
import SyncNowButton from "@/components/shell/SyncNowButton";
import StatusSummary from "@/components/verification/StatusSummary";
import StudentTable, { downloadCsv } from "@/components/verification/StudentTable";
import VerificationRegister from "@/components/verification/VerificationRegister";

const TITLES: Record<ModuleId, string> = {
  overview: "Overview",
  verification: "Document verification",
  forms: "Form submissions",
  queue: "Verification queue",
  complaints: "Complaints and requests",
  "id-cards": "ID cards",
  profile: "My profile",
};

export default function Dashboard({
  rows,
  audit,
  initialView,
  initialFilters,
  initialTab,
  events = [],
  me = null,
  canSignOut = false,
  canSync = false,
}: {
  rows: StudentRow[];
  audit: LoadAudit;
  initialView: ModuleId;
  initialFilters: Filters;
  initialTab: VerificationTab;
  events?: StatusEvent[];
  /** The person signed in; null with the shared password or on the Registrar's own computer. */
  me?: Staff | null;
  canSignOut?: boolean;
  canSync?: boolean;
}) {
  const [view, setView] = useState<ModuleId>(initialView === "profile" && !me ? "overview" : initialView);
  const [tab, setTab] = useState<VerificationTab>(initialTab);
  const [pendingOnly, setPendingOnly] = useState(false);
  // Objects, so picking the same status again still applies it to a list whose filter was changed since.
  const [inboxPick, setInboxPick] = useState<{ status: RequestStatus | "" }>({ status: "Open" });
  const [formPick, setFormPick] = useState<{ status: OverallStatus | "" }>({ status: "" });
  const [filters, setFilters] = useState<Filters>(() => pruneFilters(rows, initialFilters));
  const deferred = useDeferredValue(filters);

  useEffect(() => {
    document.title = `${TITLES[view]} | Registrar Office`;
  }, [view]);

  // New figures from the Sheet: the mascot says what students moved to.
  const lastRows = useRef(rows);
  useEffect(() => {
    say(...statusNews(lastRows.current, rows));
    lastRows.current = rows;
  }, [rows]);

  // Keep the URL in step so a view can be bookmarked.
  useEffect(() => {
    const q = toQuery(view, view === "verification" ? filters : {}, tab);
    if (q !== window.location.search) window.history.replaceState(null, "", q || window.location.pathname);
  }, [view, filters, tab]);

  // Every change re-checks the other lists, e.g. a new School clears a Program from another School.
  const update = (next: Filters, changed: keyof Filters) => setFilters(pruneFilters(rows, next, changed));
  const setOne = (k: keyof Filters, v: string) => update({ ...filters, [k]: v }, k);

  const facets = useMemo(() => facetedOptions(rows, filters), [rows, filters]);
  const filtered = useMemo(() => applyFilters(rows, deferred), [rows, deferred]);
  const k = useMemo(() => kpis(filtered), [filtered]);
  const allCounts = useMemo(() => kpis(rows).counts, [rows]);
  const fees = useMemo(() => byFeeStatus(filtered), [filtered]);
  const residence = useMemo(() => groupByStatus(filtered, "residence"), [filtered]);
  const unknown = useMemo(() => unrecognisedWords(rows), [rows]);
  const datedRows = useMemo(() => withCheckDates(rows, events), [rows, events]);

  // The register drills down: schools, then the chosen school's programs.
  const drill = filters.institute ? "program" : "institute";
  const register = useMemo(
    () => (drill === "program" ? groupByStatus(filtered, "program") : bySchool(filtered)),
    [filtered, drill],
  );

  // `pick` is a complaint or form status, or a filter for the verification screen.
  const open = (v: "verification" | "complaints" | "id-cards" | "forms" | "queue", pick?: string | Filters) => {
    if (v === "complaints") setInboxPick({ status: (pick as RequestStatus) ?? "Open" });
    if (v === "verification") setFilters(typeof pick === "object" ? pick : {});
    if (v === "forms") setFormPick({ status: (pick as OverallStatus) ?? "" });
    setView(v);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="deck min-h-dvh gap-5 p-3 sm:p-4 lg:flex">
      <LiveUpdates since={audit.loadedAt} />
      <Sidebar
        active={view}
        onSelect={(v) => {
          if (v !== view) setFormPick({ status: "" });
          setView(v);
        }}
        person={me?.name}
        canSignOut={canSignOut}
      />

      <Mascot
        name={me?.name}
        pendingInSheet={allCounts.Pending}
        onGo={(v) => open(v, v === "forms" ? "Pending" : v === "complaints" ? "Open" : v === "verification" ? { status: "Pending" } : undefined)}
      />

      <main className="mt-5 min-w-0 flex-1 lg:mt-0">
        <div className="mx-auto max-w-[var(--container)] px-1 pt-3 pb-36">
          {view === "overview" && (
            <>
              <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
                <h1>Overview</h1>
                <SyncNowButton lastSync={audit.loadedAt} canSync={canSync} />
              </header>
              <div className="mt-5">
                <OverviewHome students={datedRows} onOpen={open} />
              </div>
            </>
          )}

          {view === "forms" && (
            <>
              <header className="flex flex-wrap items-end gap-x-6 gap-y-3">
                <div className="min-w-0">
                  <h1>Form submissions</h1>
                  <p className="mt-1 text-sm text-muted">Documents students uploaded through the Google Form. Verify or reject each one.</p>
                </div>
                <a href="/qr?for=form" className="btn btn--primary ml-auto">
                  QR poster
                </a>
              </header>
              <div className="mt-8">
                <FormSubmissions signedInAs={me?.name} pick={formPick} />
              </div>
            </>
          )}

          {view === "profile" && me && <MyProfile me={me} />}

          {view === "id-cards" && (
            <>
              <header className="min-w-0">
                <h1>ID cards</h1>
                <p className="mt-1 text-sm text-muted">Printing and delivery of student ID cards, from the ID card Sheet. Updates every 5 minutes.</p>
              </header>
              <div className="mt-8">
                <IdCards />
              </div>
            </>
          )}

          {view === "queue" && (
            <>
              <header className="flex flex-wrap items-end gap-x-6 gap-y-3">
                <div className="min-w-0">
                  <h1>Verification queue</h1>
                  <p className="mt-1 text-sm text-muted">Students take a token from the QR form; the standee shows who goes in next</p>
                </div>
                <div className="ml-auto flex flex-wrap gap-2">
                  <a href="/queue" target="_blank" rel="noopener" className="btn btn--quiet border border-rule">
                    Open student form
                  </a>
                  <a href="/standee" target="_blank" rel="noopener" className="btn btn--quiet border border-rule">
                    Open standee screen
                  </a>
                  <a href="/qr?for=queue" className="btn btn--primary">
                    QR poster
                  </a>
                </div>
              </header>
              <div className="mt-8">
                <QueueDesk />
              </div>
            </>
          )}

          {view === "complaints" && (
            <>
              <header className="flex flex-wrap items-end gap-x-6 gap-y-3">
                <div className="min-w-0">
                  <h1>Complaints and requests</h1>
                  <p className="mt-1 text-sm text-muted">Raised by students through the QR form</p>
                </div>
                <a href="/qr" className="btn btn--primary ml-auto">
                  QR poster
                </a>
              </header>
              <div className="mt-8">
                <ComplaintsInbox pick={inboxPick} />
              </div>
            </>
          )}

          {view === "verification" && (
            <>
              <header className="flex flex-wrap items-end gap-x-6 gap-y-3">
                <div className="min-w-0">
                  <h1>Document verification</h1>
                  <div className="mt-2">
                    <SyncNowButton lastSync={audit.loadedAt} canSync={canSync} />
                  </div>
                </div>
                <div className="ml-auto flex flex-wrap gap-2">
                  <a
                    href={`/api/staff/report${filters.institute ? `?school=${encodeURIComponent(filters.institute)}` : ""}`}
                    className="btn btn--quiet border border-rule"
                    data-report={filters.institute || "all"}
                  >
                    {filters.institute ? "Download school report" : "Download report"}
                  </a>
                  <button type="button" className="btn btn--primary" onClick={() => downloadCsv(filtered)} disabled={filtered.length === 0}>
                    Export CSV
                  </button>
                </div>
              </header>

              <div role="tablist" aria-label="Document verification" className="mt-6 flex gap-1 border-b border-rule">
                {(
                  [
                    ["summary", "Summary"],
                    ["records", "Student records"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => setTab(id)}
                    className={`-mb-px border-b-2 px-3 py-2 text-sm ${
                      tab === id ? "border-accent font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="panel mt-6 p-4 md:p-5">
                <FilterBar filters={filters} facets={facets} onChange={update} />
              </div>

              <div className="mt-5">
                <StatusSummary k={k} activeStatus={filters.status} onStatus={(s: StatusBucket | "") => setOne("status", s)} />
              </div>

              {tab === "summary" ? (
                <div className="mt-5 space-y-5">
                  <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                    <DailyProgress rows={filtered} events={events} />
                    <PendingDocuments
                      rows={filtered}
                      onShowStudents={() => {
                        setPendingOnly(true);
                        setTab("records");
                        window.scrollTo({ top: 0 });
                      }}
                    />
                  </div>
                  <VerificationRegister
                    id="register"
                    title={drill === "program" ? "Verification by program" : "Verification by school"}
                    groupLabel={drill === "program" ? "Program" : "School"}
                    rows={register}
                    onSelect={(g) => setOne(drill, g)}
                    selected={drill === "program" ? filters.program : filters.institute}
                  >
                    {drill === "program" ? (
                      <p className="text-sm text-muted">
                        In {filters.institute}.{" "}
                        <button
                          type="button"
                          className="rounded-[4px] text-accent-deep underline underline-offset-2 hover:text-ink"
                          onClick={() => update({ ...filters, institute: "", program: "" }, "institute")}
                        >
                          Back to all schools
                        </button>
                      </p>
                    ) : (
                      <p className="text-sm text-muted">Select a school to see its programs.</p>
                    )}
                  </VerificationRegister>

                  <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                    <VerificationRegister id="fee" title="By fee status" groupLabel="Fee status" rows={fees} compact onSelect={(g) => setOne("feeStatus", g)} selected={filters.feeStatus} />
                    <VerificationRegister id="residence" title="By residence" groupLabel="Residence" rows={residence} compact onSelect={(g) => setOne("residence", g)} selected={filters.residence} />
                  </div>

                  <DataQualityNote audit={audit} unknownWords={unknown} />
                </div>
              ) : (
                <div className="mt-5">
                  <StudentTable rows={filtered} onClear={() => update({}, "search")} pendingOnly={pendingOnly} onPendingOnly={setPendingOnly} />
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
