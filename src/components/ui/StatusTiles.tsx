"use client";
import CountUp from "@/components/ui/CountUp";

export type Tile = { status: string; label: string; value: number; color?: string };

/** The counts a list can be filtered by, spread across the panel, over one bar of the same parts. `status: ""` is the total. */
export default function StatusTiles({ tiles, active, onPick, name }: { tiles: Tile[]; active: string; onPick: (status: string) => void; name: string }) {
  const parts = tiles.filter((t) => t.color && t.value > 0);
  return (
    <>
      <ul aria-label={name} className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]">
        {tiles.map((t) => {
          const on = active === t.status;
          return (
            <li key={t.label}>
              <button type="button" aria-pressed={on} onClick={() => onPick(on ? "" : t.status)} className={`row-link -mx-3 block w-[calc(100%+1.5rem)] rounded-input px-3 py-2 text-left ${on ? "bg-accent-soft" : ""}`}>
                <span className="flex items-center gap-2 text-sm text-ink-2">
                  {t.color && <span aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: t.color }} />}
                  {t.label}
                </span>
                <span className="mt-1.5 block font-display text-[2.25rem] font-semibold leading-none tabular-nums" data-count={t.status}>
                  <CountUp value={t.value} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div role="img" aria-label={`${name}: ${parts.map((p) => `${p.label} ${p.value}`).join(", ") || "none"}`} className="mt-5 flex h-3 gap-[2px] overflow-hidden rounded-[4px] bg-paper-3">
        {parts.map((p) => (
          <span key={p.label} title={`${p.label}: ${p.value.toLocaleString("en-IN")}`} style={{ flexGrow: p.value, flexBasis: 0, minWidth: 3, backgroundColor: p.color }} />
        ))}
      </div>
    </>
  );
}
