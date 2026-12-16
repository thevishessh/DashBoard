import "server-only";
import { createHash } from "node:crypto";

// Rate limits on public and login endpoints, counted per network (hashed IP, never stored raw).
export const NETWORK_LIMITS = {
  queueTokensPer10Min: 300, // a whole campus Wi-Fi shares one address on rush days; this only stops scripted floods
  loginFailuresPerHour: 10,
} as const;

/** The sender's network, hashed with a server secret: enough to rate-limit, without storing the IP address. */
export function networkHash(headers: Headers): string {
  // On Vercel the platform sets x-forwarded-for; a client cannot replace its first entry.
  const ip = (headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || headers.get("x-real-ip") || "";
  if (!ip) return "";
  const salt = process.env.AUTH_SECRET || process.env.SYNC_TOKEN || "registrar";
  return createHash("sha256").update(`${salt}:${ip}`).digest("base64url").slice(0, 32);
}
