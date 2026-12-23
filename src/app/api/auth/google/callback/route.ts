import { NextResponse, type NextRequest } from "next/server";
import { finishSignIn, OAUTH_COOKIE, type Handshake } from "@/lib/auth/google";
import { createSession, googleLogin, safeEqual, safeNext, SESSION_COOKIE, sessionCookie, sessionSecret } from "@/lib/auth/session";
import { admitStaff } from "@/lib/staff/repo";

export const dynamic = "force-dynamic";

// Google sends the browser back here. Only people on the staff list get a session.
export async function GET(req: NextRequest) {
  const done = (path: string) => {
    const res = NextResponse.redirect(new URL(path, req.url));
    res.cookies.set(OAUTH_COOKIE, "", { path: "/api/auth/google", maxAge: 0 });
    return res;
  };
  if (!googleLogin()) return done("/login");
  const q = req.nextUrl.searchParams;
  try {
    const h = JSON.parse(req.cookies.get(OAUTH_COOKIE)?.value ?? "null") as Handshake | null;
    const code = q.get("code");
    if (!h || !code || !safeEqual(q.get("state") ?? "", h.state)) return done("/login?error=google");
    const who = await finishSignIn(req.nextUrl.origin, code, h);
    if (!who) return done("/login?error=google");
    if (!(await admitStaff(who.email, who.name))) return done("/login?error=not-listed");
    const res = done(safeNext(h.next));
    res.cookies.set(SESSION_COOKIE, await createSession(sessionSecret(), who.email), sessionCookie());
    return res;
  } catch (e) {
    console.error("Google sign-in failed", e);
    return done("/login?error=google");
  }
}
