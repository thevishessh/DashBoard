import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth/session";
import { validateCardsPayload } from "@/lib/idcards/cards";
import { replaceCards } from "@/lib/idcards/repo";

export const dynamic = "force-dynamic";

// From the ID card Sheet's script (apps-script/id-cards): every card, replacing the previous copy.
export async function POST(req: Request) {
  const expected = process.env.SYNC_TOKEN;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expected || !given || !safeEqual(given, expected)) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  if (Number(req.headers.get("content-length") ?? 0) > 4_000_000) return NextResponse.json({ error: "Too large." }, { status: 413 });
  const body = await req.json().catch(() => null);
  const v = validateCardsPayload(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 422 });
  try {
    return NextResponse.json({ ok: true, cards: await replaceCards(v.cards) });
  } catch (e) {
    console.error("id card sync failed", e);
    return NextResponse.json({ error: "Could not save the ID cards." }, { status: 503 });
  }
}
