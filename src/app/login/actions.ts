"use server";
import { cookies, headers } from "next/headers";
import { getSql, hasDatabase } from "@/lib/db/client";
import { NETWORK_LIMITS, networkHash } from "@/lib/network";
import { redirect } from "next/navigation";
import { createSession, safeEqual, SESSION_COOKIE, SESSION_DAYS, sessionSecret } from "@/lib/auth/session";

export type LoginState = { error: string } | null;

/** Only same-site paths, never "//other.site". */
const safeNext = (v: FormDataEntryValue | null) => {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
};

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const expected = process.env.DASHBOARD_PASSWORD;
  if (!expected) redirect("/");
  const given = String(form.get("password") ?? "");
  // Per-network limit on wrong passwords; checked before the password so a locked-out guesser learns nothing.
  const ip = networkHash(await headers());
  const sql = ip && hasDatabase() ? getSql() : null;
  if (sql) {
    const [c] = await sql`SELECT count(*)::int AS n FROM login_failures WHERE ip_hash = ${ip} AND at > now() - interval '1 hour'`;
    if (c.n >= NETWORK_LIMITS.loginFailuresPerHour) return { error: "Too many wrong attempts from this network. Try again in an hour." };
  }
  if (!safeEqual(given, expected)) {
    if (sql) await sql`WITH old AS (DELETE FROM login_failures WHERE at < now() - interval '1 day') INSERT INTO login_failures (ip_hash) VALUES (${ip})`;
    await new Promise((r) => setTimeout(r, 800)); // slows down guessing
    return { error: "That password is not correct." };
  }
  (await cookies()).set(SESSION_COOKIE, await createSession(sessionSecret()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  redirect(safeNext(form.get("next")));
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
