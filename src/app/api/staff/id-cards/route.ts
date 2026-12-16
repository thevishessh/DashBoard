import { NextResponse } from "next/server";
import { getStaff } from "@/lib/auth/staff";
import { hasDatabase } from "@/lib/db/client";
import { listCards } from "@/lib/idcards/repo";

export const dynamic = "force-dynamic";

// Staff only: every ID card row (UID, name, programme, printing and delivery status).
export async function GET() {
  if (!(await getStaff())) return NextResponse.json({ error: "Enter the dashboard password first." }, { status: 401 });
  if (!hasDatabase()) return NextResponse.json({ error: "The database is not set up on this deployment." }, { status: 503 });
  try {
    return NextResponse.json(await listCards(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("listCards failed", e);
    return NextResponse.json({ error: "The ID cards could not be loaded. Try again." }, { status: 503 });
  }
}
