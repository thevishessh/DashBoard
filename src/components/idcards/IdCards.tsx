"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import CountUp from "@/components/ui/CountUp";
import { byProgramme, cardsCsv, countCards, CARD_STAGES, filterCards, stageOf, type CardFilters, type CardStage, type IdCard } from "@/lib/idcards/cards";

type Load = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; cards: IdCard[]; syncedAt: string | null };

const PAGE = 100;
const n = (v: number) => v.toLocaleString("en-IN");
const fmtTime = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

// One hue, light to dark, in the order a card moves: grey (not printed yet), light cobalt (printed), cobalt (delivered).
// Same tokens as the verification meter, so "done" reads the same everywhere. Figures sit beside every bar (contrast relief).
export const STAGE_PARTS = [
  { key: "delivered", label: "Delivered to department", color: "var(--color-status-verified)" },
  { key: "printed", label: "Printed, not delivered", color: "var(--color-status-pending)" },
  { key: "notPrinted", label: "Not printed", color: "var(--color-status-not-verified)" },
] as const;
type StageCounts = Record<(typeof STAGE_PARTS)[number]["key"], number>;

/** The three stages as one stacked bar; width is the share of `scale` (1 = full width). Segments carry their own tooltip. */
export function StageBar({ c, scale = 1, thick = false, name }: { c: StageCounts; scale?: number; thick?: boolean; name: string }) {
  const total = c.delivered + c.printed + c.notPrinted;
  const label = `${name}: ` + STAGE_PARTS.map((p) => `${p.label} ${n(c[p.key])}`).join(", ");
  return (
    <div role="img" aria-label={label} className={`flex gap-[2px] overflow-hidden rounded-[4px] ${thick ? "h-6" : "h-3"}`} style={{ width: `${Math.max(scale * 100, total ? 1 : 0)}%` }}>
      {STAGE_PARTS.map((p) =>
        c[p.key] > 0 ? (
          <span key={p.key} title={`${name}, ${p.label}: ${n(c[p.key])} of ${n(total)} (${Math.round((c[p.key] / total) * 100)}%)`} style={{ flexGrow: c[p.key], flexBasis: 0, minWidth: 2, backgroundColor: p.color }} />
        ) : null,
      )}
    </div>
  );
}

function download(cards: IdCard[]) {
  const blob = new Blob(["﻿" + cardsCsv(cards)], { type: "text/csv;charset=utf-8" }); // BOM: Excel reads UTF-8 names
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `id-cards-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** ID cards: how many are printed and delivered to departments, per programme, from the ID card Sheet. */
export default function IdCards() {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [filters, setFilters] = useState<CardFilters>({});
  const [limit, setLimit] = useState(PAGE);

  const fetchCards = useCallback(async () => {
    setLoad({ kind: "loading" });
    try {
      const res = await fetch("/api/staff/id-cards", { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      setLoad(res.ok ? { kind: "ready", cards: body.cards, syncedAt: body.syncedAt } : { kind: "error", message: body.error ?? "Something went wrong. Try again." });
    } catch {
      setLoad({ kind: "error", message: "No connection. Check the network and try again." });
    }
  }, []);
  useEffect(() => {
    fetchCards();
  }, [fetchCards]);

  const cards = useMemo(() => (load.kind === "ready" ? load.cards : []), [load]);
  const counts = useMemo(() => countCards(cards), [cards]);
  const programmes = useMemo(() => byProgramme(cards), [cards]);
  const shown = useMemo(() => filterCards(cards, filters), [cards, filters]);
  const maxTotal = useMemo(() => Math.max(1, ...programmes.map((p) => p.total)), [programmes]);
  const set = (k: keyof CardFilters, v: string) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setLimit(PAGE);
  };

  if (load.kind === "loading")
    return (
      <div aria-busy="true" className="space-y-3">
        <p className="text-sm text-muted">Loading ID cards.</p>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-10 rounded-[4px] bg-paper-2" />
        ))}
      </div>
    );
  if (load.kind === "error")
    return (
      <div role="alert" className="border-y border-rule py-10 text-center">
        <p className="text-ink">{load.message}</p>
        <button type="button" className="btn btn--quiet mt-3" onClick={fetchCards}>
          Try again
        </button>
      </div>
    );
  if (!cards.length)
    return (
      <p className="border-y border-rule py-10 text-center text-ink">
        No ID card data yet. It arrives from the ID card Sheet within 5 minutes of the sync script being set up.
      </p>
    );

  const tiles: { stage: CardStage | ""; label: string; value: number }[] = [
    { stage: "", label: "All cards", value: counts.total },
    { stage: "Not printed", label: "Not printed", value: counts.notPrinted },
    { stage: "Printed", label: "Printed, not delivered", value: counts.printed },
    { stage: "Delivered", label: "Delivered to department", value: counts.delivered },
  ];

  return (
    <div className="min-w-0 space-y-10">
      <section aria-labelledby="cards-head">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 id="cards-head" className="text-section">
            Printing progress
          </h2>
          {load.syncedAt && <p className="text-sm text-muted">From the ID card Sheet, updated {fmtTime(load.syncedAt)}</p>}
          <button type="button" className="btn btn--quiet ml-auto" onClick={fetchCards}>
            Refresh
          </button>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-x-8 gap-y-4 md:grid-cols-4">
          {tiles.map((t) => {
            const on = (filters.stage ?? "") === t.stage;
            return (
              <li key={t.label}>
                <button type="button" aria-pressed={on} onClick={() => set("stage", t.stage)} className={`row-link -mx-2 w-full rounded-input px-2 py-1 text-left ${on ? "bg-accent-soft" : ""}`}>
                  <span className="block text-sm text-muted">{t.label}</span>
                  <span className="block font-display text-[2.25rem] font-semibold leading-none tracking-[-0.03em] tabular-nums"><CountUp value={t.value} /></span>
                  {t.stage && counts.total > 0 && <span className="text-xs text-muted">{Math.round((t.value / counts.total) * 100)}%</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-6">
          <StageBar c={counts} thick name="All cards" />
          <ul aria-label="Legend" className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
            {STAGE_PARTS.map((p) => (
              <li key={p.key} className="flex items-center gap-2">
                <span aria-hidden="true" className="inline-block size-3 rounded-[3px]" style={{ backgroundColor: p.color }} />
                {p.label} <span className="tabular-nums text-ink">{n(counts[p.key])}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="prog-head" className="min-w-0">
        <h2 id="prog-head" className="text-section">
          By programme
        </h2>
        <p className="mt-1 text-sm text-muted">Most cards still to print first. Bars are drawn to one scale, so a longer bar is a bigger programme. Choose a programme to see its students.</p>
        <div className="mt-3 max-h-[420px] overflow-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead className="sticky top-0 bg-paper text-xs text-muted">
              <tr className="border-b border-rule">
                {["Programme", "Not printed", "Printed", "Delivered", "Total", "Cards"].map((h, i) => (
                  <th key={h} scope="col" className={`whitespace-nowrap py-2 pr-4 font-medium ${i && i < 5 ? "text-right" : "text-left"} ${i === 5 ? "w-[32%] min-w-[180px]" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {programmes.map((p) => (
                <tr key={p.programme} className={`row-link border-b border-rule/70 ${filters.programme === p.programme ? "bg-accent-soft" : ""}`} onClick={() => set("programme", filters.programme === p.programme ? "" : p.programme)}>
                  <th scope="row" className="py-2 pr-4 text-left font-normal">
                    <button type="button" className="rounded-[4px] text-left text-ink" onClick={(e) => { e.stopPropagation(); set("programme", filters.programme === p.programme ? "" : p.programme); }}>
                      {p.programme}
                    </button>
                  </th>
                  <td className={`py-2 pr-4 text-right tabular-nums ${p.notPrinted ? "font-medium text-ink" : "text-muted"}`}>{n(p.notPrinted)}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-ink-2">{n(p.printed)}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-ink-2">{n(p.delivered)}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-ink-2">{n(p.total)}</td>
                  <td className="py-2 pr-4 align-middle">
                    <StageBar c={p} scale={p.total / maxTotal} name={p.programme} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="list-head" className="min-w-0 space-y-4">
        <form role="search" aria-label="Filter ID cards" onSubmit={(e) => e.preventDefault()} className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(2,minmax(0,1fr))_minmax(0,2fr)]">
          <label className="min-w-0 text-xs text-muted">
            Stage
            <select className="control mt-1 block w-full pl-2.5 pr-7" value={filters.stage ?? ""} onChange={(e) => set("stage", e.target.value)}>
              <option value="">All</option>
              {CARD_STAGES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="min-w-0 text-xs text-muted">
            Programme
            <select className="control mt-1 block w-full truncate pl-2.5 pr-7" value={filters.programme ?? ""} onChange={(e) => set("programme", e.target.value)}>
              <option value="">All</option>
              {[...programmes].sort((a, b) => a.programme.localeCompare(b.programme)).map((p) => (
                <option key={p.programme}>{p.programme}</option>
              ))}
            </select>
          </label>
          <label className="col-span-2 min-w-0 text-xs text-muted md:col-span-1">
            Search by name or UID
            <input type="search" className="control mt-1 block w-full px-3" value={filters.search ?? ""} onChange={(e) => set("search", e.target.value)} />
          </label>
        </form>

        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 id="list-head" className="text-section">
            Students
          </h2>
          <p className="text-sm text-muted">
            {n(shown.length)} of {n(cards.length)} shown
          </p>
          <button type="button" className="btn btn--quiet ml-auto border border-rule" disabled={!shown.length} onClick={() => download(shown)}>
            Download CSV
          </button>
        </div>
        {shown.length === 0 ? (
          <p className="border-y border-rule py-10 text-center text-ink">No ID cards match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead className="text-xs text-muted">
                <tr className="border-b border-rule">
                  {["Student", "Programme", "Printing status", "Delivered to dept.", "Stage"].map((h) => (
                    <th key={h} scope="col" className="whitespace-nowrap py-2 pr-4 text-left font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, limit).map((c) => (
                  <tr key={`${c.programme}|${c.uid}`} className="border-b border-rule/70">
                    <th scope="row" className="py-2.5 pr-4 text-left font-normal">
                      <span className="block font-medium text-ink">{c.name}</span>
                      <span className="uid block text-xs text-muted">{c.uid}</span>
                    </th>
                    <td className="py-2.5 pr-4 text-ink-2">{c.programme}</td>
                    <td className="py-2.5 pr-4 text-ink-2">{c.printing || "—"}</td>
                    <td className="py-2.5 pr-4 text-ink-2">{c.delivered || "—"}</td>
                    <td className="whitespace-nowrap py-2.5">
                      <StageBadge stage={stageOf(c)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length > limit && (
              <button type="button" className="btn btn--quiet mt-4" onClick={() => setLimit((v) => v + PAGE)}>
                Show {Math.min(PAGE, shown.length - limit)} more
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function StageBadge({ stage }: { stage: CardStage }) {
  const cls = stage === "Delivered" ? "bg-accent-soft text-accent-deep" : stage === "Printed" ? "border border-rule text-ink" : "bg-paper-2 text-ink-2";
  return <span className={`inline-flex h-6 items-center rounded-pill px-2.5 text-xs font-medium ${cls}`}>{stage}</span>;
}
