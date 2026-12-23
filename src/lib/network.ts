import "server-only";
import { createHash } from "node:crypto";

// Rate limits on public and login endpoints, counted per network (hashed IP, never stored raw).
export const NETWORK_LIMITS = {
  lookupsPerUidPerHour: 10, // wrong references tried for one UID on the public status check
  loginFailuresPerHour: 10,
} as const;

/** Hashed with a server secret, so the limits can count something without storing it. */
export function secretHash(text: string): string {
  const salt = process.env.AUTH_SECRET || process.env.SYNC_TOKEN || "registrar";
  return createHash("sha256").update(`${salt}:${text}`).digest("base64url").slice(0, 32);
}

/** The sender's network, hashed with a server secret: enough to rate-limit, without storing the IP address. */
export function networkHash(headers: Headers): string {
  // On Vercel the platform sets x-forwarded-for; a client cannot replace its first entry.
  const ip = (headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || headers.get("x-real-ip") || "";
  return ip && secretHash(ip);
}
