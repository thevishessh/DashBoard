// ID cards: rows from the "Student ID Card Data 2026" Sheet (one tab per programme). Pure; safe for the browser.
import { UID_PATTERN } from "@/config/columns";

export interface IdCard {
  uid: string;
  name: string;
  programme: string; // the Sheet tab
  printing: string; // as typed: "Printed" | "Not Printed" | ...
  delivered: string; // "DELIVERED TO DEPT." as typed: "YES" or blank
}

export type CardStage = "Not printed" | "Printed" | "Delivered";
export const CARD_STAGES: CardStage[] = ["Not printed", "Printed", "Delivered"];

const clean = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** Delivered (to the department) wins; then printed; anything else counts as not printed yet. */
export function stageOf(c: Pick<IdCard, "printing" | "delivered">): CardStage {
  // The office writes "YES" or "Printed" in the delivered column; both mean delivered.
  if (/^(y|printed)/.test(clean(c.delivered))) return "Delivered";
  return clean(c.printing).startsWith("printed") ? "Printed" : "Not printed";
}

export interface CardCounts {
  total: number;
  notPrinted: number;
  printed: number; // printed, not yet delivered
  delivered: number;
}

export function countCards(cards: IdCard[]): CardCounts {
  const c = { total: 0, notPrinted: 0, printed: 0, delivered: 0 };
  for (const card of cards) {
    const s = stageOf(card);
    c.total++;
    if (s === "Delivered") c.delivered++;
    else if (s === "Printed") c.printed++;
    else c.notPrinted++;
  }
  return c;
}

/** Counts per programme tab, most cards still to print first. */
export function byProgramme(cards: IdCard[]): ({ programme: string } & CardCounts)[] {
  const groups = new Map<string, IdCard[]>();
  for (const c of cards) {
    const list = groups.get(c.programme);
    if (list) list.push(c);
    else groups.set(c.programme, [c]);
  }
  return [...groups.entries()]
    .map(([programme, list]) => ({ programme, ...countCards(list) }))
    .sort((a, b) => b.notPrinted - a.notPrinted || b.printed - a.printed || a.programme.localeCompare(b.programme));
}

export interface CardFilters {
  stage?: CardStage | "";
  programme?: string;
  search?: string; // UID or name
}

export function filterCards(cards: IdCard[], f: CardFilters): IdCard[] {
  const q = (f.search ?? "").trim().toLowerCase();
  return cards.filter(
    (c) =>
      (!f.stage || stageOf(c) === f.stage) &&
      (!f.programme || c.programme === f.programme) &&
      (!q || c.uid.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)),
  );
}

/** CSV for Excel; a cell starting with = + - @ is prefixed so it is never run as a formula. */
export function cardsCsv(cards: IdCard[]): string {
  const cell = (v: string) => {
    const s = /^[=+\-@]/.test(v) ? `'${v}` : v;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["UID", "Name", "Programme", "Printing status", "Delivered to dept.", "Stage"];
  return [head, ...cards.map((c) => [c.uid, c.name, c.programme, c.printing, c.delivered, stageOf(c)])]
    .map((r) => r.map(cell).join(","))
    .join("\r\n");
}

export const MAX_CARDS = 20_000;
const MAX_LEN = 200;

/** Validates what the Sheet's script sends: { cards: [{ uid, name, programme, printing, delivered }] }. */
export function validateCardsPayload(body: unknown): { ok: true; cards: IdCard[] } | { ok: false; error: string } {
  const input = (body as { cards?: unknown } | null)?.cards;
  if (!Array.isArray(input)) return { ok: false, error: "Expected { cards: [...] }." };
  if (input.length === 0) return { ok: false, error: "No cards." };
  if (input.length > MAX_CARDS) return { ok: false, error: `At most ${MAX_CARDS} cards.` };
  const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, MAX_LEN) : "");
  const seen = new Set<string>();
  const cards: IdCard[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const uid = str(o.uid).replace(/\s+/g, "").toUpperCase();
    const programme = str(o.programme);
    if (!UID_PATTERN.test(uid) || !programme) continue;
    const key = `${programme}\u0000${uid}`; // a UID may sit in two tabs; each tab's row is its own card entry
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push({ uid, name: str(o.name), programme, printing: str(o.printing), delivered: str(o.delivered) });
  }
  if (!cards.length) return { ok: false, error: "No rows with a valid UID." };
  return { ok: true, cards };
}
