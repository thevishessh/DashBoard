import { NextResponse, type NextRequest } from "next/server";
import { OAUTH_COOKIE, startSignIn } from "@/lib/auth/google";
import { googleLogin, safeNext, sessionCookie } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

// Sends the browser to Google; the handshake waits in a cookie for ten minutes.
export function GET(req: NextRequest) {
  if (!googleLogin()) return NextResponse.redirect(new URL("/login", req.url));
  const { url, handshake } = startSignIn(req.nextUrl.origin, safeNext(req.nextUrl.searchParams.get("next")));
  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_COOKIE, JSON.stringify(handshake), { ...sessionCookie(), path: "/api/auth/google", maxAge: 600 });
  return res;
}
