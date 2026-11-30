import { NextResponse } from "next/server";
import { UID_PATTERN } from "@/config/columns";
import { getStaff } from "@/lib/auth/staff";
import { listStudents, rerunAi, reviewUpload, studentDetail, type StudentFilter } from "@/lib/uploads/repo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const FILTERS: StudentFilter[] = ["review", "flagged", "complete", "all"];

// Staff only. ?uid=... -> one student's uploads with what the AI read; otherwise the list (?filter=&q=).
export async function GET(req: Request) {
  if (!(await getStaff())) return NextResponse.json({ error: "Sign in to see uploads." }, { status: 401 });
  const p = new URL(req.url).searchParams;
  try {
    const uid = (p.get("uid") ?? "").toUpperCase();
    if (uid) {
      if (!UID_PATTERN.test(uid)) return NextResponse.json({ error: "Unknown UID." }, { status: 404 });
      return NextResponse.json(await studentDetail(uid), { headers: { "Cache-Control": "no-store" } });
    }
    const filter = FILTERS.includes(p.get("filter") as StudentFilter) ? (p.get("filter") as StudentFilter) : "review";
    return NextResponse.json(await listStudents(filter, (p.get("q") ?? "").slice(0, 60)), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("uploads list failed", e);
    return NextResponse.json({ error: "Uploads could not be loaded." }, { status: 503 });
  }
}

// Staff only. { id, action: "approve" | "reject" | "ai", reason? }
export async function POST(req: Request) {
  const staff = await getStaff();
  if (!staff) return NextResponse.json({ error: "Sign in to review uploads." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const id = Number(b?.id);
  const reason = typeof b?.reason === "string" ? b.reason.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: "Unknown upload." }, { status: 422 });
  try {
    if (b.action === "ai") {
      return (await rerunAi(id)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "AI check is not available for this file." }, { status: 409 });
    }
    if (b.action !== "approve" && b.action !== "reject") return NextResponse.json({ error: "Unknown action." }, { status: 422 });
    if (b.action === "reject" && !reason) return NextResponse.json({ error: "Tell the student why, so they can fix it." }, { status: 422 });
    const ok = await reviewUpload(id, b.action === "approve" ? "approved" : "rejected", reason, staff.name);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Unknown upload." }, { status: 404 });
  } catch (e) {
    console.error("upload review failed", e);
    return NextResponse.json({ error: "The change could not be saved. Try again." }, { status: 503 });
  }
}
