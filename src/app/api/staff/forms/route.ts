import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/auth/staff";
import { formScriptReady, getSubmission, listSubmissions, saveCheck, ScriptError } from "@/lib/forms/script";
import { filterSubmissions, OVERALL_STATUSES, sortSubmissions, type SubmissionFilters, type SubmissionSummary } from "@/lib/forms/submissions";
import { istToday } from "@/lib/metrics";
import { buildSubmissionsReport, toBuffer } from "@/lib/reports/workbooks";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

// The Google script takes 3-4 s to list submissions; share one answer for a minute across staff on this
// server instance. A save clears it, so a checked document shows at once.
const LIST_TTL_MS = 60_000;
const store = globalThis as unknown as { __formsList?: { at: number; list: ReturnType<typeof listSubmissions> } };
function cachedList() {
  const hit = store.__formsList;
  if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.list;
  const list = listSubmissions();
  store.__formsList = { at: Date.now(), list };
  list.catch(() => {
    if (store.__formsList?.list === list) store.__formsList = undefined;
  });
  return list;
}

function fail(e: unknown) {
  if (e instanceof ScriptError) return NextResponse.json({ error: e.message }, { status: e.fromScript ? 400 : 502 });
  console.error("form script call failed", e);
  return NextResponse.json({ error: "The Google script could not be reached. Try again." }, { status: 502 });
}

async function guard() {
  if (!(await getStaff())) return NextResponse.json({ error: "Enter the dashboard password first." }, { status: 401 });
  if (!formScriptReady()) return NextResponse.json({ error: "FORM_SCRIPT_URL and FORM_SCRIPT_TOKEN are not set on this deployment." }, { status: 503 });
  return null;
}

// Staff only. ?uid=X returns one student with documents, ?format=xlsx the filtered list as Excel; otherwise the list of all submissions.
export async function GET(req: NextRequest) {
  const blocked = await guard();
  if (blocked) return blocked;
  const uid = req.nextUrl.searchParams.get("uid")?.trim();
  try {
    if (uid) return NextResponse.json({ student: await getSubmission(uid) }, { headers: NO_STORE });
    if (req.nextUrl.searchParams.get("format") === "xlsx") {
      const f = Object.fromEntries(req.nextUrl.searchParams) as SubmissionFilters;
      const rows = sortSubmissions(filterSubmissions((await cachedList()) as SubmissionSummary[], f), f.sort);
      const status = OVERALL_STATUSES.find((s) => s === f.status) ?? "All";
      return new NextResponse(new Uint8Array(await toBuffer(buildSubmissionsReport(rows))), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="Form submissions - ${status} - ${istToday()}.xlsx"`,
          ...NO_STORE,
        },
      });
    }
    return NextResponse.json({ students: await cachedList() }, { headers: NO_STORE });
  } catch (e) {
    return fail(e);
  }
}

// Staff only: verify or reject one document. The script validates every field again.
export async function POST(req: NextRequest) {
  const blocked = await guard();
  if (blocked) return blocked;
  const b = await req.json().catch(() => null);
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const input = {
    uid: str(b?.uid, 20),
    document: str(b?.document, 80),
    status: str(b?.status, 10),
    remarks: str(b?.remarks, 500),
    staff: str(b?.staff, 60),
    files: Array.isArray(b?.files) ? b.files.slice(0, 20).map((f: unknown) => str(f, 100)) : [],
  };
  if (!input.uid || !input.document || !["Verified", "Rejected"].includes(input.status))
    return NextResponse.json({ error: "Choose Verified or Rejected for a document." }, { status: 400 });
  if (!input.staff) return NextResponse.json({ error: "Enter your name at the top first." }, { status: 400 });
  try {
    const saved = await saveCheck(input);
    store.__formsList = undefined;
    return NextResponse.json(saved, { headers: NO_STORE });
  } catch (e) {
    return fail(e);
  }
}
