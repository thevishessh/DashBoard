import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/auth/staff";
import { PERIODS } from "@/lib/staff/person";
import { getActivity, recordWork } from "@/lib/staff/repo";

export const dynamic = "force-dynamic";

// Everyone's work, for admins only. ?period=today|week|month|all, ?email= and ?module= narrow the list.
export async function GET(req: NextRequest) {
  const me = await getStaff();
  if (!me?.email || me.role !== "admin") return NextResponse.json({ error: "Only an admin can see everyone's work." }, { status: 403 });
  const q = (k: string) => req.nextUrl.searchParams.get(k)?.trim().slice(0, 120) ?? "";
  const period = q("period") === "all" ? "all" : (PERIODS.find((p) => p === q("period")) ?? "today");
  try {
    const activity = await getActivity({ period, email: q("email").toLowerCase(), module: q("module") });
    return NextResponse.json({ activity }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("getActivity failed", e);
    return NextResponse.json({ error: "Staff activity could not be loaded." }, { status: 503 });
  }
}

// The student list's CSV is made in the browser, which reports it here.
export async function POST(req: Request) {
  const me = await getStaff();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const rows = Number((await req.json().catch(() => null))?.rows);
  if (!Number.isInteger(rows) || rows < 0) return NextResponse.json({ error: "Expected a number of rows." }, { status: 422 });
  await recordWork(me.email, { module: "downloads", subject: "", detail: `Student records as CSV: ${rows} students`, outcome: "Downloaded" });
  return NextResponse.json({ ok: true });
}
