// Copies the allow-listed student columns into the database (used by the QR form's UID check).
import type { LoadResult } from "../data/types";
import { getSql } from "./client";

let lastSynced: LoadResult | null = null;

/**
 * Makes the table match the Sheet and records the import; skips a result it has already written.
 * A student edited live after `exportStarted` keeps that newer edit. Students no longer in the Sheet are removed,
 * unless more than a tenth would go: then the Sheet itself is probably broken.
 */
export async function syncStudents(result: LoadResult, exportStarted?: Date): Promise<number> {
  if (result === lastSynced) return 0;
  const { rows, audit } = result;
  const sql = getSql();
  const col = <K extends keyof (typeof rows)[number]>(k: K) => rows.map((r) => r[k]);

  // One statement for every row: arrays are sent as parameters and unnested by Postgres.
  // Remember the old statuses so changes that arrive through a full sync are logged too (without a name).
  await sql`
    WITH incoming AS (
      SELECT * FROM unnest(
        ${col("uid")}::text[], ${col("name")}::text[], ${col("program")}::text[], ${col("shortProgram")}::text[],
        ${col("institute")}::text[], ${col("cluster")}::text[], ${col("semester")}::text[], ${col("rawStatus")}::text[],
        ${col("feeStatus")}::text[], ${col("residence")}::text[], ${col("pendingDocs")}::text[], ${col("verifiedOn")}::text[],
        ${col("pendingDue")}::text[]) AS t(uid, name, program, short_program, institute, cluster, semester, raw_status, fee_status, residence, pending_docs, verified_on, pending_due)
    ),
    before AS (SELECT uid, raw_status FROM students),
    gone AS (
      DELETE FROM students s
      WHERE NOT EXISTS (SELECT 1 FROM incoming i WHERE i.uid = s.uid)
        AND (SELECT count(*) FROM incoming JOIN before USING (uid)) >= 0.9 * (SELECT count(*) FROM before)
    ),
    up AS (
    INSERT INTO students (uid, name, program, short_program, institute, cluster, semester, raw_status, fee_status, residence, pending_docs, verified_on, pending_due, imported_at)
    SELECT *, now() FROM incoming
    ON CONFLICT (uid) DO UPDATE SET
      name = EXCLUDED.name, program = EXCLUDED.program, short_program = EXCLUDED.short_program,
      institute = EXCLUDED.institute, cluster = EXCLUDED.cluster, semester = EXCLUDED.semester,
      raw_status = EXCLUDED.raw_status, fee_status = EXCLUDED.fee_status, residence = EXCLUDED.residence,
      pending_docs = EXCLUDED.pending_docs, verified_on = EXCLUDED.verified_on, pending_due = EXCLUDED.pending_due,
      imported_at = now()
    WHERE students.imported_at <= ${exportStarted?.toISOString() ?? "infinity"}::timestamptz
    RETURNING uid, raw_status
    )
    INSERT INTO status_events (uid, from_status, to_status, actor, source)
    SELECT up.uid, before.raw_status, up.raw_status, '', 'full sync'
    FROM up JOIN before USING (uid)
    WHERE before.raw_status IS DISTINCT FROM up.raw_status`;

  const meta = { ...audit, source: audit.source.replace(/^xlsx: /, "") };
  await sql`
    INSERT INTO import_meta (id, audit, imported_at) VALUES (1, ${JSON.stringify(meta)}::jsonb, now())
    ON CONFLICT (id) DO UPDATE SET audit = EXCLUDED.audit, imported_at = now()`;

  lastSynced = result;
  return rows.length;
}
