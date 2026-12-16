import { NextResponse } from "next/server";
import { networkHash } from "@/lib/network";
import { publicState, takeToken } from "@/lib/queue/repo";
import { validateQueueEntry } from "@/lib/queue/validate";

export const dynamic = "force-dynamic";

// Public: token numbers only (the standee and the student's waiting page poll this).
export async function GET() {
  try {
    return NextResponse.json(await publicState(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("publicState failed", e);
    return NextResponse.json({ error: "The queue could not be loaded." }, { status: 503 });
  }
}

// Public: a student takes a token after ticking their documents. Responds with the token only.
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 4_000)
    return NextResponse.json({ error: "The form is too large." }, { status: 413 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "The form could not be read. Reload the page and try again." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return NextResponse.json({ error: "The form could not be read." }, { status: 400 });

  const v = validateQueueEntry(body);
  if (!v.ok) return NextResponse.json({ errors: v.errors }, { status: 422 });
  try {
    const r = await takeToken(v.value, networkHash(req.headers));
    if (!r.ok) {
      if (r.reason === "too_many_network")
        return NextResponse.json({ error: "Too many tokens taken from this network right now. Try again in a few minutes." }, { status: 429 });
      const uid =
        r.reason === "held_by_other_phone"
          ? "This UID already has a token today from another mobile number. Use that number, or visit the Registrar Office help desk."
          : "This UID is not in the document verification list. Visit the Registrar Office help desk.";
      return NextResponse.json({ errors: { uid } }, { status: 422 });
    }
    return NextResponse.json({ token: r.token, day: r.day, existing: r.existing }, { status: r.existing ? 200 : 201 });
  } catch (e) {
    console.error("takeToken failed", e);
    return NextResponse.json({ error: "Your token could not be issued. Try again in a minute." }, { status: 503 });
  }
}
