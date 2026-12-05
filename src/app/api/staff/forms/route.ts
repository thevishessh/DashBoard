import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/auth/staff";
import { formScriptReady, getSubmission, listSubmissions, saveCheck, ScriptError } from "@/lib/forms/script";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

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

// Staff only. ?uid=X returns one student with documents; otherwise the list of all submissions.
export async function GET(req: NextRequest) {
  const blocked = await guard();
  if (blocked) return blocked;
  const uid = req.nextUrl.searchParams.get("uid")?.trim();
  try {
    if (uid) return NextResponse.json({ student: await getSubmission(uid) }, { headers: NO_STORE });
    return NextResponse.json({ students: await listSubmissions() }, { headers: NO_STORE });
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
    return NextResponse.json(await saveCheck(input), { headers: NO_STORE });
  } catch (e) {
    return fail(e);
  }
}
