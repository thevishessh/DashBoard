"use client";
import { useState } from "react";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** The next round number at or above v that splits into 4 whole steps. */
function top(v: number) {
  const step = 10 ** Math.floor(Math.log10(Math.max(v, 4) / 4));
  return [1, 2, 5, 10].map((m) => m * step * 4).find((t) => t >= v && Number.isInteger(t / 4)) ?? step * 40;
}

/** A running total by day as a filled curve from zero. Hover, touch or the arrow keys read any day. */
export default function Trend({ points, name, unit }: { points: { date: string; value: number; added: number }[]; name: string; unit: string }) {
  const [at, setAt] = useState<number | null>(null);
  const last = points.length - 1;
  const max = top(Math.max(...points.map((p) => p.value)));
  const x = (i: number) => (i / last) * 100;
  const y = (v: number) => 100 - (v / max) * 100;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p.value)}`).join("");
  const p = points[at ?? last];
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(last, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * last))));
  };
  const ticks = [0, Math.round(last / 4), Math.round(last / 2), Math.round((3 * last) / 4), last];

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 text-xs tabular-nums text-muted">
      <div aria-hidden="true" className="flex h-full flex-col justify-between text-right leading-none">
        {[4, 3, 2, 1, 0].map((i) => (
          <span key={i}>{((max / 4) * i).toLocaleString("en-IN")}</span>
        ))}
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={`${name}. Use the arrow keys to read each day.`}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={at ?? last}
        aria-valuetext={`${day(p.date)}: ${p.value} ${unit}, ${p.added} that day`}
        className="relative my-1.5 h-48 min-w-0 cursor-crosshair touch-pan-y rounded-[4px] md:h-56"
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          if (!step) return;
          e.preventDefault();
          setAt(Math.min(last, Math.max(0, (at ?? last) + step)));
        }}
      >
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <defs>
            <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--color-status-verified)" stopOpacity="0.5" />
              <stop offset="1" stopColor="var(--color-status-verified)" stopOpacity="0.03" />
            </linearGradient>
          </defs>
          {[0, 25, 50, 75, 100].map((g) => (
            <path key={g} d={`M0 ${g}H100`} stroke="var(--color-rule)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          <path d={`${line}V100H0Z`} fill="url(#trend-fill)" />
          <path d={line} fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {at !== null && <path d={`M${x(at)} 0V100`} stroke="var(--color-muted)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        <span aria-hidden="true" className="ring-glow absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-key-face bg-accent" style={{ left: `${x(at ?? last)}%`, top: `${y(p.value)}%` }} />
        {at !== null && (
          <div aria-hidden="true" className="pointer-events-none absolute top-1 z-10 whitespace-nowrap rounded-input border border-rule-2 bg-paper-2 px-3 py-2 text-ink-2" style={{ left: `${x(at)}%`, transform: `translateX(${at > last / 2 ? "calc(-100% - 10px)" : "10px"})` }}>
            <span className="block text-muted">{day(p.date)}</span>
            <span className="block text-sm font-semibold text-ink">
              {p.value.toLocaleString("en-IN")} {unit}
            </span>
            {p.added} that day
          </div>
        )}
      </div>
      <span />
      <div aria-hidden="true" className="flex justify-between pt-1">
        {ticks.map((i) => (
          <span key={i} className={i === ticks[1] || i === ticks[3] ? "max-sm:hidden" : ""}>{i === last ? "Today" : day(points[i].date)}</span>
        ))}
      </div>
    </div>
  );
}
