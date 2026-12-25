import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth/session";
import { invalidateData } from "@/lib/data";
import { getSql } from "@/lib/db/client";
import { parseDueDate, parseSheetDate } from "@/lib/data/parse";
import { validateRowsPayload, type LiveField } from "@/lib/sync/rows";

export const dynamic = "force-dynamic";

const COLUMN: Record<LiveField, string> = {
  rawStatus: "raw_status",
  name: "name",
  program: "program",
  shortProgram: "short_program",
  institute: "institute",
  cluster: "cluster",
  semester: "semester",
  feeStatus: "fee_status",
  residence: "residence",
  pendingDocs: "pending_docs",
  verifiedOn: "verified_on",
  pendingDue: "pending_due",
};

// Live edits from the Google Sheet's script: only the rows that changed, applied in one statement.
// Students not yet in the database are left for the next full sync (which adds new students).
export async function POST(req: Request) {
  const expected = process.env.SYNC_TOKEN;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expected || !given || !safeEqual(given, expected)) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  if (Number(req.headers.get("content-length") ?? 0) > 2_000_000) return NextResponse.json({ error: "Too large." }, { status: 413 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Not JSON." }, { status: 400 });
  }
  const v = validateRowsPayload(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 422 });

  // Dates may arrive as dd/mm/yyyy or ISO; store them as YYYY-MM-DD like the full sync does.
  const col = (k: LiveField) =>
    v.rows.map((r) => {
      if (!(k in r.fields)) return null;
      const val = r.fields[k] as string;
      return k === "verifiedOn" ? parseSheetDate(val) : k === "pendingDue" ? parseDueDate(val) : val;
    });
  try {
    const sql = getSql();
    const uids = v.rows.map((r) => r.uid);
    // One statement: remember the old statuses, apply the edit, and log every status that really changed.
    const updated = await sql`
      WITH before AS (SELECT * FROM students WHERE uid = ANY(${uids}::text[])),
      upd AS (
      UPDATE students s SET
        raw_status    = COALESCE(v.raw_status, s.raw_status),
        name          = COALESCE(v.name, s.name),
        program       = COALESCE(v.program, s.program),
        short_program = COALESCE(v.short_program, s.short_program),
        institute     = COALESCE(v.institute, s.institute),
        cluster       = COALESCE(v.cluster, s.cluster),
        semester      = COALESCE(v.semester, s.semester),
        fee_status    = COALESCE(v.fee_status, s.fee_status),
        residence     = COALESCE(v.residence, s.residence),
        pending_docs  = COALESCE(v.pending_docs, s.pending_docs),
        verified_on   = COALESCE(v.verified_on, s.verified_on),
        pending_due   = COALESCE(v.pending_due, s.pending_due),
        imported_at   = now()
      FROM unnest(
        ${uids}::text[],
        ${col("rawStatus")}::text[], ${col("name")}::text[], ${col("program")}::text[], ${col("shortProgram")}::text[],
        ${col("institute")}::text[], ${col("cluster")}::text[], ${col("semester")}::text[], ${col("feeStatus")}::text[],
        ${col("residence")}::text[], ${col("pendingDocs")}::text[], ${col("verifiedOn")}::text[], ${col("pendingDue")}::text[]
      ) AS v(uid, ${sql.unsafe(Object.values(COLUMN).join(", "))})
      WHERE s.uid = v.uid
      RETURNING s.*
      ),
      logged AS (
        INSERT INTO status_events (uid, from_status, to_status, actor, source)
        SELECT upd.uid, before.raw_status, upd.raw_status, ${v.by}, 'live edit'
        FROM upd JOIN before USING (uid)
        WHERE before.raw_status IS DISTINCT FROM upd.raw_status
        RETURNING 1
      ),
      -- Other edits by a known person, for the staff activity list.
      noted AS (
        INSERT INTO staff_actions (email, module, subject, detail, outcome)
        SELECT ${v.by}, 'verification', uid, detail, 'Changed' FROM (
          SELECT upd.uid, concat_ws('; ',
            CASE WHEN before.pending_docs <> upd.pending_docs THEN 'Pending documents: ' || COALESCE(NULLIF(upd.pending_docs, ''), 'none') END,
            CASE WHEN before.verified_on <> upd.verified_on THEN 'Verification date: ' || COALESCE(NULLIF(upd.verified_on, ''), 'removed') END,
            CASE WHEN before.pending_due <> upd.pending_due THEN 'Due date: ' || COALESCE(NULLIF(upd.pending_due, ''), 'removed') END,
            CASE WHEN (before.name, before.program, before.short_program, before.institute, before.cluster, before.semester, before.fee_status, before.residence)
              IS DISTINCT FROM (upd.name, upd.program, upd.short_program, upd.institute, upd.cluster, upd.semester, upd.fee_status, upd.residence) THEN 'Student details in the Sheet' END
          ) AS detail FROM upd JOIN before USING (uid)
        ) d WHERE detail <> '' AND ${v.by}::text <> ''
      )
      SELECT upd.uid, (SELECT count(*)::int FROM logged) AS changed FROM upd`;
    const label = `Google Sheet, live edit ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`;
    await sql`
      UPDATE import_meta SET imported_at = now(), audit = jsonb_set(audit, '{source}', to_jsonb(${label}::text))
      WHERE id = 1`;
    invalidateData();
    return NextResponse.json({ ok: true, updated: updated.length, statusChanges: updated[0]?.changed ?? 0, unknown: v.rows.length - updated.length });
  } catch (e) {
    console.error("live sync failed", e);
    return NextResponse.json({ error: "Could not save the edit." }, { status: 503 });
  }
}
