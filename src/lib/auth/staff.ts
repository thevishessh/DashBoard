import "server-only";
import { cookies } from "next/headers";
import { findStaff, type Person } from "@/lib/staff/repo";
import { googleLogin, readSession, SESSION_COOKIE, signInRequired } from "./session";

/** Who is using the dashboard. `email` is empty without personal sign-in (own computer, or the shared password). */
export type Staff = Pick<Person, "email" | "name" | "role">;

const OFFICE: Staff = { email: "", name: "Registrar Office", role: "staff" };

/** Student-form-only deployment (PUBLIC_SITE_ONLY=true): no dashboard at all. */
export function isPublicSite(): boolean {
  return process.env.PUBLIC_SITE_ONLY === "true";
}

/** The person signed in. With Google sign-in the staff list is checked on every request, so turning someone off works at once. */
export async function getStaff(): Promise<Staff | null> {
  if (isPublicSite()) return null;
  if (!signInRequired()) return OFFICE;
  const session = await readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  return googleLogin() ? findStaff(session.email) : OFFICE;
}
