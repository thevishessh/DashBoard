import { NextResponse } from "next/server";
import { getStaff } from "@/lib/auth/staff";
import { validatePerson } from "@/lib/staff/person";
import { listPeople, recordWork, savePerson } from "@/lib/staff/repo";

export const dynamic = "force-dynamic";

async function admin() {
  const me = await getStaff();
  return me?.email && me.role === "admin" ? me : null;
}
const refused = () => NextResponse.json({ error: "Only an admin can manage staff." }, { status: 403 });

export async function GET() {
  if (!(await admin())) return refused();
  try {
    return NextResponse.json({ people: await listPeople() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("listPeople failed", e);
    return NextResponse.json({ error: "The staff list could not be loaded." }, { status: 503 });
  }
}

// Adds a person, or changes the one with that email.
export async function POST(req: Request) {
  const me = await admin();
  if (!me) return refused();
  const v = validatePerson(await req.json().catch(() => null));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 422 });
  if (v.value.email === me.email && (v.value.role !== "admin" || !v.value.active))
    return NextResponse.json({ error: "You cannot remove your own admin access. Ask another admin." }, { status: 422 });
  try {
    await savePerson(v.value);
    const p = v.value;
    await recordWork(me.email, { module: "staff", subject: p.email, detail: `Staff list: ${p.name}, ${p.role}, sign-in ${p.active ? "allowed" : "turned off"}`, outcome: "Saved" });
    return NextResponse.json({ people: await listPeople() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("savePerson failed", e);
    return NextResponse.json({ error: "The change could not be saved. Try again." }, { status: 503 });
  }
}
