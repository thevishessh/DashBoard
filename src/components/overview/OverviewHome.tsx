"use client";
import { useEffect, useMemo, useState } from "react";
import { STATUS_LABELS } from "@/config/status";
import type { StudentRow } from "@/lib/data/types";
import { bySchool, kpis, weeklyVerified } from "@/lib/metrics";
import type { RequestRow } from "@/lib/requests/repo";
import { complaintStats } from "@/lib/requests/inbox";
import { byProgramme, countCards, type IdCard } from "@/lib/idcards/cards";
import CountUp from "@/components/ui/CountUp";
import { STAGE_PARTS, StageBar } from "@/components/idcards/IdCards";
import StatusBar from "@/components/ui/StatusBar";

type Load = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; rows: RequestRow[] };
type CardLoad = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; cards: IdCard[] };
type Open = (view: "verification" | "complaints" | "id-cards", status?: string) => void;

const n = (v: number) => v.toLocaleString("en-IN");

/** The home screen: one block per module. Each block is its name, four headline cards and a details panel. */
export default function OverviewHome({ students, onOpen }: { students: StudentRow[]; onOpen: Open }) {
  return (
    <div className="grid grid-cols-1 gap-10">
      <VerificationBlock students={students} onOpen={onOpen} />
      <ComplaintsBlock onOpen={onOpen} />
      <IdCardsBlock onOpen={onOpen} />
    </div>
  );
}

/** A module block: its name and open button, then its cards and details. */
function Block({ id, title, sub, button, primary = false, onOpen, children }: { id: string; title: string; sub: string; button: string; primary?: boolean; onOpen: () => void; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-head`} className="min-w-0 space-y-3 md:space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div className="min-w-0">
          <h2 id={`${id}-head`} className="text-[22px]">
            {title}
          </h2>
          <p className="mt-1 text-sm text-muted">{sub}</p>
        </div>
        <button type="button" className={`btn whitespace-nowrap ${primary ? "btn--primary" : ""}`} onClick={onOpen}>
          {button}
        </button>
      </div>
      {children}
    </section>
  );
}

type Stat = { kpi: string; title: string; value: number; note: string; hero?: boolean; open: () => void; openLabel: string };

/** Four headline counts as cards, the first on the green hero card. Each arrow opens the module. */
function StatRow({ cards }: { cards: Stat[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
      {cards.map((c) => (
        <article key={c.kpi} className={`panel lift flex min-h-[150px] min-w-0 flex-col p-[18px] sm:p-5 xl:min-h-[164px] ${c.hero ? "panel--hero" : ""}`}>
          <div className="flex items-start justify-between gap-2.5">
            <h3 className="text-[14.5px] font-medium tracking-[-0.015em] sm:text-[16.5px]">{c.title}</h3>
            <button
              type="button"
              onClick={c.open}
              aria-label={c.openLabel}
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
            <span className="kpi-value">
              <CountUp value={c.value} />
            </span>
          </p>
          <p className={`text-[11.5px] sm:text-[13px] ${c.hero ? "text-accent-wash" : "text-muted"}`}>{c.note}</p>
        </article>
      ))}
    </div>
  );
}

/** The details panel under a row: a main column and a ranked list on the right. */
function Details({ children, side }: { children: React.ReactNode; side?: React.ReactNode }) {
  return (
    <div className="panel grid min-w-0 grid-cols-1 gap-8 p-5 md:p-7 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-12">
      <div className="min-w-0">{children}</div>
      {side && <div className="min-w-0 lg:border-l lg:border-rule lg:pl-12">{side}</div>}
    </div>
  );
}

function Ranked({ title, rows }: { title: string; rows: { name: string; value: number }[] }) {
  return (
    <>
      <h4 className="text-sm font-medium text-muted">{title}</h4>
      <ul className="mt-3 divide-y divide-rule border-y border-rule text-sm">
        {rows.map((r) => (
          <li key={r.name} className="flex items-baseline gap-3 py-3">
            <span className="min-w-0 flex-1 truncate text-ink-2" title={r.name}>
              {r.name}
            </span>
            <span className="text-lg font-semibold tabular-nums text-ink">{n(r.value)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" className="panel space-y-3 p-5 md:p-7">
      <div className="h-6 rounded-[4px] bg-paper-2" />
      <div className="h-20 rounded-input bg-paper-2" />
    </div>
  );
}

function Failed({ message }: { message: string }) {
  return (
    <p role="alert" className="panel p-5 text-sm text-error md:p-7">
      {message}
    </p>
  );
}

function VerificationBlock({ students, onOpen }: { students: StudentRow[]; onOpen: Open }) {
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
  const open = () => onOpen("verification");
  const lbl = (t: string) => `Open document verification: ${t}`;
  const review = k.counts.Unknown + k.counts.Blank;

  return (
    <Block id="ov-verification" title="Document verification" sub="Student documents checked by the office, from the verification Sheet" button="Open document verification" primary onOpen={open}>
      <StatRow
        cards={[
          { kpi: "Total", title: "Total students", value: k.total, note: `${k.percent.Verified}% verified so far`, hero: true, open, openLabel: lbl("total students") },
          { kpi: "Verified", title: STATUS_LABELS.Verified, value: k.counts.Verified, note: `${week.thisWeek} this week, ${week.lastWeek} last week`, open, openLabel: lbl("verified") },
          { kpi: "Pending", title: STATUS_LABELS.Pending, value: k.counts.Pending, note: "Documents in, check not finished", open, openLabel: lbl("pending") },
          { kpi: "Not Verified", title: STATUS_LABELS["Not Verified"], value: k.counts["Not Verified"], note: "Not checked yet", open, openLabel: lbl("not verified") },
        ]}
      />
      <Details side={mostPending.length > 0 && <Ranked title="Most pending, by school" rows={mostPending.map((s) => ({ name: s.group, value: s.Pending }))} />}>
        <p className="text-ink-2">
          <b className="font-semibold text-ink">{n(k.counts.Verified)}</b> verified of <b className="font-semibold text-ink">{n(k.total)}</b> students, {k.percent.Verified}%.{" "}
          <b className="font-semibold text-ink">{week.thisWeek}</b> newly verified this week (last week {week.lastWeek}).
        </p>
        <div className="mt-5">
          <StatusBar counts={k.counts} total={k.total} thick />
        </div>
        <p className="mt-5 border-t border-rule pt-4 text-sm text-ink-2">
          <b className="font-semibold text-ink" data-kpi="Needs review">{n(review)}</b> need review: no status in the Sheet, or a word the dashboard does not know.
        </p>
      </Details>
    </Block>
  );
}

function ComplaintsBlock({ onOpen }: { onOpen: Open }) {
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
  const by = (st: "Open" | "In progress" | "Resolved" | "Closed") => s?.byStatus[st] ?? 0;
  const awaiting = by("Open") + by("In progress");
  const go = (st?: string) => () => onOpen("complaints", st);
  const lbl = (t: string) => `Open complaints and requests: ${t}`;

  return (
    <Block id="ov-complaints" title="Complaints and requests" sub="Raised by students through the QR form" button="Open complaints and requests" onOpen={go()}>
      <StatRow
        cards={[
          { kpi: "awaiting", title: "Awaiting action", value: awaiting, note: s ? `${s.lastWeek} raised in the last 7 days` : "Loading", hero: true, open: go("Open"), openLabel: lbl("awaiting action") },
          { kpi: "Open", title: "Open", value: by("Open"), note: "Not picked up yet", open: go("Open"), openLabel: lbl("open") },
          { kpi: "In progress", title: "In progress", value: by("In progress"), note: "Being worked on", open: go("In progress"), openLabel: lbl("in progress") },
          { kpi: "Resolved", title: "Resolved", value: by("Resolved"), note: `${by("Closed")} closed as well`, open: go("Resolved"), openLabel: lbl("resolved") },
        ]}
      />
      {load.kind === "loading" && <Skeleton />}
      {load.kind === "error" && <Failed message={load.message} />}
      {s && s.total === 0 && (
        <div className="panel p-5 md:p-7">
          <p className="text-ink">No requests yet.</p>
          <p className="mt-1 text-sm text-muted">Print the QR poster and put it where students can scan it.</p>
          <a href="/qr" className="btn btn--quiet mt-4">
            Open the QR poster
          </a>
        </div>
      )}
      {s && s.total > 0 && (
        <Details side={<Ranked title="Awaiting action, by category" rows={s.byCategory.slice(0, 5).map((c) => ({ name: c.category, value: c.open }))} />}>
          <p className="text-ink-2">
            <b className="font-semibold text-ink">{n(s.total)}</b> requests in all: {n(by("Open"))} open, {n(by("In progress"))} in progress, {n(by("Resolved"))} resolved and {n(by("Closed"))} closed.
          </p>
          <p className="mt-4 border-t border-rule pt-4 text-sm text-ink-2">
            {s.waitingOver3Days > 0 ? (
              <>
                <b className="font-semibold text-ink">{s.waitingOver3Days}</b> waiting more than 3 days, the oldest for <b className="font-semibold text-ink">{s.oldestOpenDays} days</b>.
              </>
            ) : awaiting > 0 ? (
              "Nothing has waited more than 3 days."
            ) : (
              "Every request has been answered."
            )}
          </p>
        </Details>
      )}
    </Block>
  );
}

function IdCardsBlock({ onOpen }: { onOpen: Open }) {
  const [load, setLoad] = useState<CardLoad>({ kind: "loading" });

  useEffect(() => {
    let live = true;
    fetch("/api/staff/id-cards", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!live) return;
        setLoad(res.ok ? { kind: "ready", cards: body.cards ?? [] } : { kind: "error", message: body.error ?? "ID cards could not be loaded." });
      })
      .catch(() => live && setLoad({ kind: "error", message: "No connection. ID cards could not be loaded." }));
    return () => {
      live = false;
    };
  }, []);

  const cards = useMemo(() => (load.kind === "ready" ? load.cards : []), [load]);
  const c = useMemo(() => (load.kind === "ready" ? countCards(cards) : null), [load, cards]);
  const toPrint = useMemo(() => byProgramme(cards).filter((p) => p.notPrinted > 0).slice(0, 3), [cards]);
  const open = () => onOpen("id-cards");
  const lbl = (t: string) => `Open ID cards: ${t}`;
  const pct = (v: number) => (c && c.total ? Math.round((v / c.total) * 100) : 0);

  return (
    <Block id="ov-id-cards" title="ID cards" sub="Printing and delivery of student ID cards, from the ID card Sheet" button="Open ID cards" onOpen={open}>
      <StatRow
        cards={[
          { kpi: "Cards", title: "All ID cards", value: c?.total ?? 0, note: c ? `${pct(c.delivered)}% delivered so far` : "Loading", hero: true, open, openLabel: lbl("all ID cards") },
          { kpi: "delivered", title: "Delivered", value: c?.delivered ?? 0, note: "Handed to the department", open, openLabel: lbl("delivered") },
          { kpi: "printed", title: "Printed", value: c?.printed ?? 0, note: "Printed, not delivered yet", open, openLabel: lbl("printed, not delivered") },
          { kpi: "notPrinted", title: "Not printed", value: c?.notPrinted ?? 0, note: "Still to print", open, openLabel: lbl("not printed") },
        ]}
      />
      {load.kind === "loading" && <Skeleton />}
      {load.kind === "error" && <Failed message={load.message} />}
      {c && c.total === 0 && <p className="panel p-5 text-ink md:p-7">No ID card data yet. It arrives from the ID card Sheet within 5 minutes.</p>}
      {c && c.total > 0 && (
        <Details side={toPrint.length > 0 && <Ranked title="Most cards still to print, by programme" rows={toPrint.map((p) => ({ name: p.programme, value: p.notPrinted }))} />}>
          <StageBar c={c} thick name="All cards" />
          <ul aria-label="Legend" className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
            {STAGE_PARTS.map((p) => (
              <li key={p.key} className="flex items-center gap-2">
                <span aria-hidden="true" className="inline-block size-3 rounded-[3px]" style={{ backgroundColor: p.color }} />
                {p.label}{" "}
                <span className="tabular-nums text-ink">
                  {n(c[p.key])} ({pct(c[p.key])}%)
                </span>
              </li>
            ))}
          </ul>
        </Details>
      )}
    </Block>
  );
}
