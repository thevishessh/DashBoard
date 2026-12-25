import { getCache } from "@vercel/functions";
import { after, NextResponse, type NextRequest } from "next/server";
import { getStaff, type Staff } from "@/lib/auth/staff";
import { loadData } from "@/lib/data";
import { courseOf } from "@/lib/forms/course";
import { formScriptReady, getSubmission, listSubmissions, saveCheck, ScriptError } from "@/lib/forms/script";
import { filterSubmissions, OVERALL_STATUSES, sortSubmissions, type SubmissionFilters, type SubmissionSummary } from "@/lib/forms/submissions";
import { recordWork } from "@/lib/staff/repo";
import { istToday } from "@/lib/metrics";
import { buildSubmissionsReport, toBuffer } from "@/lib/reports/workbooks";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

// The Google script takes 4-5 s to list submissions, so the last list is kept in Vercel's shared cache (all server
// instances). The browser shows it at once and asks for ?fresh=1 when it is marked stale. Category never leaves here.
const KEY = "forms-list-3"; // 3: course and branch
const KEEP_S = 7 * 86_400;
const STALE_MS = 60_000;
const EXPORT_MAX_AGE_MS = 5 * 60_000;
type SavedList = { at: number; students: SubmissionSummary[] };
async function officialPrograms(): Promise<Map<string, string>> {
  try {
    return new Map((await loadData()).rows.map((r) => [r.uid.toUpperCase(), r.program]));
  } catch (e) {
    console.error("official programmes not loaded", e);
    return new Map();
  }
}
async function freshList(): Promise<SavedList> {
  const at = Date.now();
  const [submissions, official] = await Promise.all([listSubmissions(), officialPrograms()]);
  const students = submissions as (SubmissionSummary & { category?: string })[];
  // The office's own list knows the course for sure; what the student typed is used only for a UID not on it.
  const list = { at, students: students.map(({ category: _, ...r }) => ({ ...r, ...courseOf(official.get(r.uid.trim().toUpperCase()), r.course) })) };
  await getCache().set(KEY, list, { ttl: KEEP_S }).catch((e) => console.error("forms list not saved", e));
  return list;
}
const savedList = async () => ((await getCache().get(KEY).catch(() => null)) as SavedList | null) ?? freshList();

function fail(e: unknown) {
  if (e instanceof ScriptError) return NextResponse.json({ error: e.message }, { status: e.fromScript ? 400 : 502 });
  console.error("form script call failed", e);
  return NextResponse.json({ error: "The Google script could not be reached. Try again." }, { status: 502 });
}

function guard(staff: Staff | null) {
  if (!staff) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!formScriptReady()) return NextResponse.json({ error: "FORM_SCRIPT_URL and FORM_SCRIPT_TOKEN are not set on this deployment." }, { status: 503 });
  return null;
}

// Staff only. ?uid=X returns one student with documents, ?format=xlsx the filtered list as Excel; otherwise the list of all submissions.
export async function GET(req: NextRequest) {
  const me = await getStaff();
  const blocked = guard(me);
  if (blocked) return blocked;
  const uid = req.nextUrl.searchParams.get("uid")?.trim();
  try {
    if (uid) return NextResponse.json({ student: await getSubmission(uid) }, { headers: NO_STORE });
    if (req.nextUrl.searchParams.get("format") === "xlsx") {
      const f = Object.fromEntries(req.nextUrl.searchParams) as SubmissionFilters;
      let list = await savedList();
      if (Date.now() - list.at > EXPORT_MAX_AGE_MS) list = await freshList();
      const rows = sortSubmissions(filterSubmissions(list.students, f), f.sort);
      const status = OVERALL_STATUSES.find((s) => s === f.status) ?? "All";
      await recordWork(me?.email ?? "", { module: "downloads", subject: "", detail: `Form submissions as Excel: ${status}, ${rows.length} students`, outcome: "Downloaded" });
      return new NextResponse(new Uint8Array(await toBuffer(buildSubmissionsReport(rows))), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="Form submissions - ${status} - ${istToday()}.xlsx"`,
          ...NO_STORE,
        },
      });
    }
    const { at, students } = await (req.nextUrl.searchParams.has("fresh") ? freshList() : savedList());
    return NextResponse.json({ students, stale: Date.now() - at > STALE_MS }, { headers: NO_STORE });
  } catch (e) {
    return fail(e);
  }
}

// Staff only: verify or reject one document. The script validates every field again.
export async function POST(req: NextRequest) {
  const me = await getStaff();
  const blocked = guard(me);
  if (blocked) return blocked;
  const b = await req.json().catch(() => null);
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const input = {
    uid: str(b?.uid, 20),
    document: str(b?.document, 80),
    status: str(b?.status, 10),
    remarks: str(b?.remarks, 500),
    // Signed in personally: always their own name. A typed name counts only with the shared password.
    staff: me?.email ? me.name : str(b?.staff, 60),
    files: Array.isArray(b?.files) ? b.files.slice(0, 20).map((f: unknown) => str(f, 100)) : [],
  };
  if (!input.uid || !input.document || !["Verified", "Rejected"].includes(input.status))
    return NextResponse.json({ error: "Choose Verified or Rejected for a document." }, { status: 400 });
  if (!input.staff) return NextResponse.json({ error: "Enter your name at the top first." }, { status: 400 });
  try {
    const saved = await saveCheck(input);
    await recordWork(me?.email ?? "", { module: "forms", subject: input.uid.toUpperCase(), detail: input.document + (input.remarks && `: ${input.remarks}`), outcome: input.status });
    // The saved list is out of date now; reload it, so the next person does not wait for it.
    await getCache().delete(KEY).catch((e) => console.error("forms list not cleared", e));
    after(() => freshList().catch((e) => console.error("forms list refresh failed", e)));
    return NextResponse.json(saved, { headers: NO_STORE });
  } catch (e) {
    return fail(e);
  }
}
