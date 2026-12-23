import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { safeEqual } from "./session";

// Google sign-in (OpenID Connect, authorization code with PKCE). Only the email and name are asked for.
export const OAUTH_COOKIE = "rd_oauth";

/** What the browser keeps for the few minutes it is at Google. */
export type Handshake = { state: string; nonce: string; verifier: string; next: string };

const random = () => randomBytes(32).toString("base64url");
export const callbackUrl = (origin: string) => `${origin}/api/auth/google/callback`;

export function startSignIn(origin: string, next: string): { url: string; handshake: Handshake } {
  const handshake = { state: random(), nonce: random(), verifier: random(), next };
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: callbackUrl(origin),
    response_type: "code",
    scope: "openid email profile",
    state: handshake.state,
    nonce: handshake.nonce,
    code_challenge: createHash("sha256").update(handshake.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${q}`, handshake };
}

/** Checks the claims of an ID token that came straight from Google over TLS, so its signature needs no second check. */
export function readIdToken(idToken: string, nonce: string, clientId: string, now = Date.now()): { email: string; name: string } | null {
  try {
    const c = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString());
    const ok =
      c.aud === clientId &&
      ["https://accounts.google.com", "accounts.google.com"].includes(c.iss) &&
      Number(c.exp) * 1000 > now &&
      typeof c.nonce === "string" &&
      safeEqual(c.nonce, nonce) &&
      c.email_verified === true &&
      typeof c.email === "string";
    return ok ? { email: c.email.toLowerCase(), name: String(c.name ?? "") } : null;
  } catch {
    return null;
  }
}

export async function finishSignIn(origin: string, code: string, h: Handshake) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    cache: "no-store",
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: callbackUrl(origin),
      grant_type: "authorization_code",
      code_verifier: h.verifier,
    }),
  });
  if (!res.ok) throw new Error(`Google token endpoint answered ${res.status}`);
  return readIdToken(String((await res.json()).id_token ?? ""), h.nonce, process.env.GOOGLE_CLIENT_ID!);
}
