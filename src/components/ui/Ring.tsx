export type Part = { key: string; label: string; value: number; color: string };

const R = 84;
const LEN = 2 * Math.PI * R;
const GAP = 3;

/** Parts of a whole as a ring, starting at 12 o'clock. The first part (the work that is done) glows; the centre holds the headline. */
export default function Ring({ parts, name, children, className = "" }: { parts: Part[]; name: string; children: React.ReactNode; className?: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const live = parts.filter((p) => p.value > 0);
  let at = 0;
  return (
    <div className={`relative aspect-square ${className}`}>
      <svg viewBox="0 0 200 200" role="img" aria-label={`${name}: ${total ? parts.map((p) => `${p.label} ${p.value.toLocaleString("en-IN")}`).join(", ") : "no data"}`} className="size-full -rotate-90 overflow-visible">
        <circle cx="100" cy="100" r="97" fill="none" stroke="var(--color-rule-2)" strokeWidth="4" strokeDasharray="1 7.466" />
        <circle cx="100" cy="100" r={R} fill="none" stroke="var(--color-paper-3)" strokeWidth="13" />
        {live.map((p) => {
          const len = (p.value / total) * LEN;
          const from = at;
          at += len;
          return (
            <circle key={p.key} cx="100" cy="100" r={R} fill="none" stroke={p.color} strokeWidth="13" strokeDasharray={`${live.length > 1 ? Math.max(len - GAP, 1.5) : len} ${LEN}`} strokeDashoffset={-from} className={p === parts[0] ? "ring-glow" : undefined}>
              <title>{`${p.label}: ${p.value.toLocaleString("en-IN")}`}</title>
            </circle>
          );
        })}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">{children}</div>
    </div>
  );
}
