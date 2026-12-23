import { NextResponse } from "next/server";
import { getStaff } from "@/lib/auth/staff";
import { deskState, finishToken } from "@/lib/queue/repo";
import { recordWork } from "@/lib/staff/repo";

export const dynamic = "force-dynamic";

// Staff only: the student at the desk with their documents, and the queue around them.
export async function GET() {
  if (!(await getStaff())) return NextResponse.json({ error: "Sign in to see the queue." }, { status: 401 });
  try {
    return NextResponse.json(await deskState(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("deskState failed", e);
    return NextResponse.json({ error: "The queue could not be loaded." }, { status: 503 });
  }
}

// Staff only: { token, outcome: "verified" | "absent" } finishes that token and calls the next student.
export async function POST(req: Request) {
  const staff = await getStaff();
  if (!staff) return NextResponse.json({ error: "Sign in to update the queue." }, { status: 401 });
  let body: { token?: unknown; outcome?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "The update could not be read." }, { status: 400 });
  }
  const token = Number(body?.token);
  const outcome = body?.outcome;
  if (!Number.isInteger(token) || token < 1 || (outcome !== "verified" && outcome !== "absent"))
    return NextResponse.json({ error: "Unknown token or outcome." }, { status: 422 });
  try {
    if (!(await finishToken(token, outcome, staff.name)))
      return NextResponse.json({ error: `Token ${token} is no longer at the desk.` }, { status: 409 });
    await recordWork(staff.email, { module: "queue", subject: `Token ${token}`, detail: "", outcome: outcome === "verified" ? "Verified" : "Absent" });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("finishToken failed", e);
    return NextResponse.json({ error: "The update could not be saved. Try again." }, { status: 503 });
  }
}
