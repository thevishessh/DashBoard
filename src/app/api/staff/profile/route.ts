import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/auth/staff";
import { getProfile } from "@/lib/staff/repo";

export const dynamic = "force-dynamic";

// The signed-in person's own profile. ?email= opens someone else's, for admins only.
export async function GET(req: NextRequest) {
  const me = await getStaff();
  if (!me?.email) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const email = req.nextUrl.searchParams.get("email")?.trim().toLowerCase() || me.email;
  if (email !== me.email && me.role !== "admin") return NextResponse.json({ error: "You can only open your own profile." }, { status: 403 });
  try {
    const profile = await getProfile(email);
    if (!profile) return NextResponse.json({ error: "This person is not on the staff list." }, { status: 404 });
    return NextResponse.json({ profile }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("getProfile failed", e);
    return NextResponse.json({ error: "The profile could not be loaded." }, { status: 503 });
  }
}
