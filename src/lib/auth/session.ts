// Sign-in for the hosted dashboard: a signed cookie, nothing stored server-side. It carries the staff member's email
// once Google sign-in is set up; until then one shared password gives a cookie without an email.
// Uses Web Crypto so the same code runs in the proxy and in server components.

export const SESSION_COOKIE = "rd_session";
export const SESSION_DAYS = 30;

type Env = Partial<Record<"AUTH_SECRET" | "DASHBOARD_PASSWORD" | "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET", string>>;
const fromProcess = (): Env => ({
  AUTH_SECRET: process.env.AUTH_SECRET,
  DASHBOARD_PASSWORD: process.env.DASHBOARD_PASSWORD,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
});

const enc = new TextEncoder();

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Buffer.from(sig).toString("base64url");
}

/** Constant-time comparison of two strings. */
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** "<expiry ms>.<signature>", or "<expiry ms>.<email, base64url>.<signature>" for a person's own sign-in. */
export async function createSession(secret: string, email = "", now = Date.now()): Promise<string> {
  const exp = String(now + SESSION_DAYS * 86_400_000);
  const body = email ? `${exp}.${Buffer.from(email).toString("base64url")}` : exp;
  return `${body}.${await hmac(secret, body)}`;
}

export async function verifySession(token: string | undefined, secret: string, now = Date.now()): Promise<{ email: string } | null> {
  if (!token || !secret) return null;
  const cut = token.lastIndexOf(".");
  const body = token.slice(0, Math.max(cut, 0));
  const [exp, email = ""] = body.split(".");
  if (!/^\d+$/.test(exp) || Number(exp) < now) return null;
  return safeEqual(token.slice(cut + 1), await hmac(secret, body)) ? { email: Buffer.from(email, "base64url").toString() } : null;
}

/** The secret that signs sessions: AUTH_SECRET, else derived from the password so changing it signs everyone out. */
export function sessionSecret(env: Env = fromProcess()): string {
  return env.AUTH_SECRET || (env.DASHBOARD_PASSWORD ? `pw:${env.DASHBOARD_PASSWORD}` : "");
}

/** Personal Google sign-in. Needs AUTH_SECRET: everyone knows the old password, so it must not sign personal sessions. */
export function googleLogin(env: Env = fromProcess()): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.AUTH_SECRET);
}

/** False only on the Registrar's own computer, where the app runs open. */
export function signInRequired(env: Env = fromProcess()): boolean {
  return Boolean(env.DASHBOARD_PASSWORD || env.GOOGLE_CLIENT_ID);
}

/** The session behind a cookie. With Google sign-in on, old shared-password cookies no longer count. */
export async function readSession(token: string | undefined): Promise<{ email: string } | null> {
  const s = await verifySession(token, sessionSecret());
  return s && (s.email || !googleLogin()) ? s : null;
}

/** Only same-site paths, never "//other.site" or "/\other.site". */
export function safeNext(v: unknown): string {
  return typeof v === "string" && /^\/(?![/\\])/.test(v) && !/[\t\r\n]/.test(v) ? v : "/";
}

export const sessionCookie = (days = SESSION_DAYS) =>
  ({ httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: days * 86_400 }) as const;
