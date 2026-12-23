import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth/session";
import { istToday } from "@/lib/metrics";
import { buildBackup, toBuffer } from "@/lib/reports/workbooks";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Weekly backup, fetched by apps-script/form-verification and saved to the office's Google Drive.
// Not SYNC_TOKEN: everyone who can edit the verification Sheet can read that one in its script.
export async function GET(req: Request) {
  const expected = process.env.FORM_SCRIPT_TOKEN;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expected || !given || !safeEqual(given, expected)) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  try {
    const file = await toBuffer(await buildBackup());
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="registrar-dashboard-backup-${istToday()}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("backup failed", e);
    return NextResponse.json({ error: "The backup could not be built." }, { status: 503 });
  }
}
