import { NextResponse } from "next/server";
import { getStaff } from "@/lib/auth/staff";
import { loadData } from "@/lib/data";
import { loadRecentEvents } from "@/lib/db/events";
import { istToday } from "@/lib/metrics";
import { recordWork } from "@/lib/staff/repo";
import { buildSchoolReport, toBuffer } from "@/lib/reports/workbooks";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Staff only: Excel verification report for one school (?school=...) or all schools.
export async function GET(req: Request) {
  const me = await getStaff();
  if (!me) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  const school = (new URL(req.url).searchParams.get("school") ?? "").slice(0, 200);
  try {
    const [{ rows }, events] = await Promise.all([loadData(), loadRecentEvents()]);
    if (school && !rows.some((r) => r.institute === school)) return NextResponse.json({ error: "Unknown school." }, { status: 404 });
    const file = await toBuffer(await buildSchoolReport(rows, school, events));
    const name = `Verification report - ${(school || "All schools").replace(/[^\w ().-]/g, "")} - ${istToday()}.xlsx`;
    await recordWork(me.email, { module: "downloads", subject: "", detail: `Verification report: ${school || "All schools"}`, outcome: "Downloaded" });
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("report failed", e);
    return NextResponse.json({ error: "The report could not be built." }, { status: 503 });
  }
}
