// The staff list and each person's work: shapes and checks shared by the server and the profile screen.
export type Role = "staff" | "admin";
export type Person = { email: string; name: string; role: Role; active: boolean };

export const PERIODS = ["today", "week", "month"] as const;
export type Period = (typeof PERIODS)[number];
export type Tally = { verified: number; rejected: number; all: number };

/** `staff` is a change to the staff list; `downloads` are listed but not counted as work. */
export const WORK_MODULES = ["forms", "verification", "complaints", "staff", "downloads"] as const;
/** One thing somebody did. `subject` is a UID, request number or staff email; never a student's name. */
export type Work = { at: string; module: (typeof WORK_MODULES)[number]; subject: string; detail: string; outcome: string };
export type Profile = { person: Person; tally: Record<Period, Tally>; recent: Work[] };
export type PersonRow = Person & { month: number };

/** The admin's view of everyone. `email` is empty when nobody could be named. */
export type ActivityPerson = { email: string; name: string; forms: number; formStudents: number; verification: number; complaints: number; other: number; last: string };
export type Activity = { people: ActivityPerson[]; work: (Work & { email: string; name: string })[]; more: boolean };

export function validatePerson(b: unknown): { ok: true; value: Person } | { ok: false; error: string } {
  const v = (b ?? {}) as Record<string, unknown>;
  const email = typeof v.email === "string" ? v.email.trim().toLowerCase() : "";
  const name = typeof v.name === "string" ? v.name.replace(/\s+/g, " ").trim() : "";
  if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(email) || email.length > 120) return { ok: false, error: "Enter a full email address." };
  if (!name || name.length > 60) return { ok: false, error: "Enter the person's name, 60 letters at most." };
  if (v.role !== "staff" && v.role !== "admin") return { ok: false, error: "Choose Staff or Admin." };
  if (typeof v.active !== "boolean") return { ok: false, error: "Choose whether this person can sign in." };
  return { ok: true, value: { email, name, role: v.role, active: v.active } };
}
