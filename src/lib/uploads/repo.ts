import "server-only";
import { DOCUMENTS, docLabel, UPLOAD_DOCS } from "@/config/queue";
import { getSql } from "@/lib/db/client";
import { aiWarnings, MAX_ATTEMPTS, type AiReading } from "./check";
import { aiEnabled, readDocument } from "./gemini";
import { deleteFile, readFileBytes, saveFile } from "./storage";

export type UploadStatus = "submitted" | "approved" | "rejected";

export interface UploadRow {
  id: number;
  doc: string;
  status: UploadStatus;
  reason: string;
  aiStatus: "pending" | "done" | "failed" | "off";
  ai: (AiReading & { warnings: string[] }) | null;
  aiFlag: boolean;
  contentType: string;
  size: number;
  attempts: number;
  uploadedAt: string;
  reviewedAt: string | null;
  reviewedBy: string;
}

const mapUpload = (r: Record<string, unknown>): UploadRow => ({
  id: Number(r.id),
  doc: String(r.doc),
  status: r.status as UploadStatus,
  reason: String(r.reason),
  aiStatus: r.ai_status as UploadRow["aiStatus"],
  ai: (r.ai as UploadRow["ai"]) ?? null,
  aiFlag: Boolean(r.ai_flag),
  contentType: String(r.content_type),
  size: Number(r.size),
  attempts: Number(r.attempts),
  uploadedAt: new Date(r.uploaded_at as string).toISOString(),
  reviewedAt: r.reviewed_at ? new Date(r.reviewed_at as string).toISOString() : null,
  reviewedBy: String(r.reviewed_by),
});

const REQUIRED_UPLOADS = UPLOAD_DOCS.filter((d) => d.required).map((d) => d.id as string);

type Access =
  | { ok: true; name: string }
  | { ok: false; reason: "not_in_list" | "wrong_phone" };

/** The student must be in the verification list; the first mobile number used for a UID is the only one accepted after. */
export async function studentAccess(uid: string, phone: string): Promise<Access> {
  const sql = getSql();
  const [s] = await sql`SELECT name FROM students WHERE uid = ${uid}`;
  if (!s) return { ok: false, reason: "not_in_list" };
  await sql`INSERT INTO upload_contacts (uid, phone) VALUES (${uid}, ${phone}) ON CONFLICT (uid) DO NOTHING`;
  const [c] = await sql`SELECT phone FROM upload_contacts WHERE uid = ${uid}`;
  return c.phone === phone ? { ok: true, name: String(s.name) } : { ok: false, reason: "wrong_phone" };
}

export async function studentUploads(uid: string): Promise<UploadRow[]> {
  const rows = await getSql()`SELECT * FROM doc_uploads WHERE uid = ${uid} ORDER BY id`;
  return rows.map(mapUpload);
}

/** What the student may see about their uploads: no file links, no extracted personal fields. */
export function forStudent(rows: UploadRow[]) {
  const byDoc = Object.fromEntries(
    rows.map((r) => [r.doc, { status: r.status, reason: r.reason, warnings: r.ai?.warnings ?? [], checking: r.aiStatus === "pending" }]),
  );
  const done = REQUIRED_UPLOADS.filter((d) => byDoc[d]?.status === "approved").length;
  return { docs: byDoc, requiredApproved: done, requiredTotal: REQUIRED_UPLOADS.length, complete: done === REQUIRED_UPLOADS.length };
}

type SaveResult = { ok: true; row: UploadRow } | { ok: false; reason: "approved" | "too_many" };

/** Stores a new file for (uid, doc), replacing the previous one, then runs the AI pre-check. */
export async function saveUpload(uid: string, doc: string, bytes: Uint8Array, contentType: string, listName: string): Promise<SaveResult> {
  const sql = getSql();
  const [prev] = await sql`SELECT status, attempts FROM doc_uploads WHERE uid = ${uid} AND doc = ${doc}`;
  if (prev?.status === "approved") return { ok: false, reason: "approved" };
  if (prev && Number(prev.attempts) >= MAX_ATTEMPTS) return { ok: false, reason: "too_many" };

  const pathname = await saveFile(`uploads/${uid}/${doc}`, bytes, contentType);
  const [row] = await sql`
    WITH old AS (SELECT blob_path FROM doc_uploads WHERE uid = ${uid} AND doc = ${doc})
    INSERT INTO doc_uploads (uid, doc, blob_path, content_type, size, ai_status)
    VALUES (${uid}, ${doc}, ${pathname}, ${contentType}, ${bytes.length}, ${aiEnabled() ? "pending" : "off"})
    ON CONFLICT (uid, doc) DO UPDATE SET
      blob_path = EXCLUDED.blob_path, content_type = EXCLUDED.content_type, size = EXCLUDED.size,
      attempts = doc_uploads.attempts + 1, status = 'submitted', reason = '', ai_status = EXCLUDED.ai_status,
      ai = NULL, ai_flag = false, uploaded_at = now(), reviewed_at = NULL, reviewed_by = ''
    RETURNING id, (SELECT blob_path FROM old) AS old_path`;
  if (row.old_path && row.old_path !== pathname) await deleteFile(String(row.old_path));

  if (aiEnabled()) await runAi(Number(row.id), bytes, contentType, doc, listName);
  const [fresh] = await sql`SELECT * FROM doc_uploads WHERE id = ${row.id}`;
  return { ok: true, row: mapUpload(fresh) };
}

/** Reads the file with Gemini and stores the reading. A failure (quota, timeout) leaves it for staff, never blocks the upload. */
async function runAi(id: number, bytes: Uint8Array, contentType: string, doc: string, listName: string) {
  const sql = getSql();
  try {
    const reading = await readDocument(bytes, contentType, docLabel(doc));
    const warnings = aiWarnings(reading, docLabel(doc), listName);
    await sql`UPDATE doc_uploads SET ai_status = 'done', ai = ${JSON.stringify({ ...reading, warnings })}::jsonb, ai_flag = ${warnings.length > 0} WHERE id = ${id}`;
  } catch (e) {
    console.error("AI check failed", id, e);
    await sql`UPDATE doc_uploads SET ai_status = 'failed' WHERE id = ${id}`;
  }
}

/** Staff: run the AI check again on a stored file (after a quota error, or when the key was added later). */
export async function rerunAi(id: number): Promise<boolean> {
  if (!aiEnabled()) return false;
  const sql = getSql();
  const [r] = await sql`SELECT u.*, s.name FROM doc_uploads u LEFT JOIN students s ON s.uid = u.uid WHERE u.id = ${id}`;
  if (!r) return false;
  const bytes = await readFileBytes(String(r.blob_path));
  if (!bytes) return false;
  await runAi(id, bytes, String(r.content_type), String(r.doc), String(r.name ?? ""));
  return true;
}

export async function getFile(id: number) {
  const [r] = await getSql()`SELECT blob_path, content_type, uid, doc FROM doc_uploads WHERE id = ${id}`;
  if (!r) return null;
  const bytes = await readFileBytes(String(r.blob_path));
  return bytes ? { bytes, contentType: String(r.content_type), name: `${r.uid}-${r.doc}` } : null;
}

export async function reviewUpload(id: number, decision: "approved" | "rejected", reason: string, actor: string): Promise<boolean> {
  const rows = await getSql()`
    UPDATE doc_uploads SET status = ${decision}, reason = ${decision === "rejected" ? reason : ""}, reviewed_at = now(), reviewed_by = ${actor}
    WHERE id = ${id} RETURNING id`;
  return rows.length > 0;
}

export type StudentFilter = "review" | "flagged" | "complete" | "all";

/** Staff list: one row per student who has uploaded, oldest waiting first so nobody is forgotten. */
export async function listStudents(filter: StudentFilter, q: string) {
  const sql = getSql();
  const search = q.trim().toUpperCase();
  const rows = await sql`
    WITH agg AS (
      SELECT uid,
        count(*) FILTER (WHERE status = 'submitted')::int AS submitted,
        count(*) FILTER (WHERE status = 'approved')::int AS approved,
        count(*) FILTER (WHERE status = 'rejected')::int AS rejected,
        count(*) FILTER (WHERE status = 'submitted' AND ai_flag)::int AS flagged,
        count(*) FILTER (WHERE status = 'approved' AND doc = ANY(${REQUIRED_UPLOADS}::text[]))::int AS required_ok,
        min(uploaded_at) FILTER (WHERE status = 'submitted') AS waiting_since,
        max(uploaded_at) AS last_upload
      FROM doc_uploads GROUP BY uid
    )
    SELECT a.*, s.name, s.program, s.institute
    FROM agg a LEFT JOIN students s ON s.uid = a.uid
    WHERE (${search} = '' OR a.uid LIKE ${"%" + search + "%"} OR upper(s.name) LIKE ${"%" + search + "%"})
      AND CASE ${filter}
        WHEN 'review' THEN a.submitted > 0
        WHEN 'flagged' THEN a.flagged > 0
        WHEN 'complete' THEN a.required_ok = ${REQUIRED_UPLOADS.length}
        ELSE true END
    ORDER BY a.flagged > 0 DESC, a.waiting_since ASC NULLS LAST, a.last_upload DESC
    LIMIT 200`;
  const [c] = await sql`
    WITH agg AS (
      SELECT uid, bool_or(status = 'submitted') AS r, bool_or(status = 'submitted' AND ai_flag) AS f,
        count(*) FILTER (WHERE status = 'approved' AND doc = ANY(${REQUIRED_UPLOADS}::text[])) AS ok
      FROM doc_uploads GROUP BY uid)
    SELECT count(*)::int AS students, count(*) FILTER (WHERE r)::int AS review, count(*) FILTER (WHERE f)::int AS flagged,
      count(*) FILTER (WHERE ok = ${REQUIRED_UPLOADS.length})::int AS complete
    FROM agg`;
  return {
    counts: c as { students: number; review: number; flagged: number; complete: number },
    requiredTotal: REQUIRED_UPLOADS.length,
    students: rows.map((r) => ({
      uid: String(r.uid),
      name: String(r.name ?? ""),
      program: String(r.program ?? ""),
      institute: String(r.institute ?? ""),
      submitted: Number(r.submitted),
      approved: Number(r.approved),
      rejected: Number(r.rejected),
      flagged: Number(r.flagged),
      requiredOk: Number(r.required_ok),
      lastUpload: new Date(r.last_upload as string).toISOString(),
    })),
  };
}

export async function studentDetail(uid: string) {
  const sql = getSql();
  const [s] = await sql`SELECT uid, name, program, institute, raw_status, pending_docs FROM students WHERE uid = ${uid}`;
  const [c] = await sql`SELECT phone FROM upload_contacts WHERE uid = ${uid}`;
  const uploads = await studentUploads(uid);
  return {
    uid,
    name: String(s?.name ?? ""),
    program: String(s?.program ?? ""),
    institute: String(s?.institute ?? ""),
    sheetStatus: String(s?.raw_status ?? ""),
    pendingDocs: String(s?.pending_docs ?? ""),
    phone: String(c?.phone ?? ""),
    uploads,
    missing: DOCUMENTS.filter((d) => d.upload && d.required && !uploads.some((u) => u.doc === d.id)).map((d) => d.id as string),
  };
}
