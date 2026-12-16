import "server-only";
import { queueDay, type QueueStatus } from "@/config/queue";
import { getSql } from "@/lib/db/client";
import { NETWORK_LIMITS } from "@/lib/network";
import type { QueueEntry } from "./validate";

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "23505";

/** Calls the next waiting student when nobody is at the desk. The one-serving index makes a race harmless. */
async function callNext(day: string) {
  try {
    await getSql()`
      UPDATE queue_tokens SET status = 'serving', called_at = now()
      WHERE id = (SELECT id FROM queue_tokens WHERE day = ${day}::date AND status = 'waiting' ORDER BY token LIMIT 1)
        AND NOT EXISTS (SELECT 1 FROM queue_tokens WHERE day = ${day}::date AND status = 'serving')`;
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
  }
}

type TakeResult =
  | { ok: true; token: number; day: string; existing: boolean }
  | { ok: false; reason: "not_in_list" | "held_by_other_phone" | "too_many_network" };

/**
 * Gives the student a token, or the one they already hold today. Only students in the verification list.
 * A held token is returned only to the phone that took it, and each network may take only a few per 10 minutes,
 * so nobody can fill the queue with other students' UIDs.
 */
export async function takeToken(e: QueueEntry, ipHash = ""): Promise<TakeResult> {
  const sql = getSql();
  const day = queueDay();
  const [student] = await sql`SELECT 1 FROM students WHERE uid = ${e.uid}`;
  if (!student) return { ok: false, reason: "not_in_list" };

  const held = async () => {
    const [h] = await sql`
      SELECT token, phone FROM queue_tokens WHERE day = ${day}::date AND uid = ${e.uid} AND status IN ('waiting', 'serving')`;
    if (!h) return null;
    return h.phone === e.phone ? ({ ok: true, token: Number(h.token), day, existing: true } as const) : ({ ok: false, reason: "held_by_other_phone" } as const);
  };
  const already = await held();
  if (already) return already;

  if (ipHash) {
    const [c] = await sql`
      SELECT count(*)::int AS n FROM queue_tokens WHERE ip_hash = ${ipHash} AND created_at > now() - interval '10 minutes'`;
    if (c.n >= NETWORK_LIMITS.queueTokensPer10Min) return { ok: false, reason: "too_many_network" };
  }

  // A clash on the next number (two students at once) is retried; a clash on the UID means they already have one.
  for (let attempt = 0; attempt < 5; attempt++) {
    const [row] = await sql`
      INSERT INTO queue_tokens (day, token, uid, phone, docs, ip_hash)
      SELECT ${day}::date, coalesce(max(token), 0) + 1, ${e.uid}, ${e.phone}, ${e.docs}::text[], ${ipHash}
      FROM queue_tokens WHERE day = ${day}::date
      ON CONFLICT DO NOTHING
      RETURNING token`;
    if (row) {
      await callNext(day);
      return { ok: true, token: Number(row.token), day, existing: false };
    }
    const raced = await held();
    if (raced) return raced;
  }
  throw new Error("Could not assign a token after 5 attempts");
}

/** Public: token numbers only, for the standee and the student's own page. */
export async function publicState() {
  const day = queueDay();
  const rows = await getSql()`SELECT token, status FROM queue_tokens WHERE day = ${day}::date ORDER BY token`;
  return {
    day,
    current: (rows.find((r) => r.status === "serving")?.token as number | undefined) ?? null,
    queue: rows.filter((r) => r.status === "waiting").map((r) => Number(r.token)),
    verified: rows.filter((r) => r.status === "verified").length,
  };
}

export interface DeskStudent {
  token: number;
  uid: string;
  name: string;
  program: string;
  institute: string;
  sheetStatus: string;
  pendingDocs: string;
  phone: string;
  docs: string[];
  calledAt: string | null;
}

/** Staff: who is at the desk now (with their record from the verification list), the waiting count, the last few done. */
export async function deskState() {
  const sql = getSql();
  const day = queueDay();
  await callNext(day); // self-heal if a call was missed
  const rows = await sql`
    SELECT q.token, q.uid, q.phone, q.docs, q.status, q.called_at, q.done_at, q.done_by,
           s.name, s.program, s.institute, s.raw_status, s.pending_docs
    FROM queue_tokens q LEFT JOIN students s ON s.uid = q.uid
    WHERE q.day = ${day}::date ORDER BY q.token`;
  const cur = rows.find((r) => r.status === "serving");
  const current: DeskStudent | null = cur
    ? {
        token: Number(cur.token),
        uid: String(cur.uid),
        name: String(cur.name ?? ""),
        program: String(cur.program ?? ""),
        institute: String(cur.institute ?? ""),
        sheetStatus: String(cur.raw_status ?? ""),
        pendingDocs: String(cur.pending_docs ?? ""),
        phone: String(cur.phone),
        docs: cur.docs as string[],
        calledAt: cur.called_at ? new Date(cur.called_at).toISOString() : null,
      }
    : null;
  const done = rows.filter((r) => r.done_at).sort((a, b) => +new Date(b.done_at) - +new Date(a.done_at));
  return {
    day,
    current,
    waiting: rows.filter((r) => r.status === "waiting").length,
    verified: rows.filter((r) => r.status === "verified").length,
    absent: rows.filter((r) => r.status === "absent").length,
    recent: done.slice(0, 10).map((r) => ({
      token: Number(r.token),
      uid: String(r.uid),
      name: String(r.name ?? ""),
      status: r.status as QueueStatus,
      doneBy: String(r.done_by),
      doneAt: new Date(r.done_at).toISOString(),
    })),
  };
}

/** Finishes the student at the desk and calls the next one. False when that token is no longer at the desk (double click). */
export async function finishToken(token: number, outcome: "verified" | "absent", actor: string): Promise<boolean> {
  const sql = getSql();
  const day = queueDay();
  const done = await sql`
    UPDATE queue_tokens SET status = ${outcome}, done_at = now(), done_by = ${actor}
    WHERE day = ${day}::date AND token = ${token} AND status = 'serving'
    RETURNING id`;
  await callNext(day);
  return done.length > 0;
}
