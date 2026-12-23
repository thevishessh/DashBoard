import "server-only";
import { STATUS_ALIASES } from "@/config/status";
import { getSql } from "@/lib/db/client";
import type { Period, Person, PersonRow, Profile, Tally, Work } from "./person";

export type { Person } from "./person";

/** Every spelling the dashboard counts as Verified. */
const VERIFIED_WORDS = Object.keys(STATUS_ALIASES).filter((w) => STATUS_ALIASES[w] === "Verified");

const toPerson = (r: Record<string, unknown>): Person => ({
  email: String(r.email),
  name: String(r.name),
  role: r.role === "admin" ? "admin" : "staff",
  active: r.active === true,
});

/** Someone on the list who may sign in, or null. */
export async function findStaff(email: string): Promise<Person | null> {
  const [r] = await getSql()`SELECT email, name, role, active FROM staff WHERE email = ${email} AND active`;
  return r ? toPerson(r) : null;
}

/** At sign-in. ADMIN_EMAIL is always let in as admin, so the office can never lock itself out. */
export async function admitStaff(email: string, googleName: string): Promise<Person | null> {
  if (email === process.env.ADMIN_EMAIL?.trim().toLowerCase())
    await getSql()`
      INSERT INTO staff (email, name, role) VALUES (${email}, ${googleName.slice(0, 60) || "Registrar Office"}, 'admin')
      ON CONFLICT (email) DO UPDATE SET role = 'admin', active = true`;
  return findStaff(email);
}

export async function savePerson(p: Person): Promise<void> {
  await getSql()`
    INSERT INTO staff (email, name, role, active) VALUES (${p.email}, ${p.name}, ${p.role}, ${p.active})
    ON CONFLICT (email) DO UPDATE SET name = excluded.name, role = excluded.role, active = excluded.active`;
}

/** Everyone on the list, with how much each has done this month (India time). */
export async function listPeople(): Promise<PersonRow[]> {
  const rows = await getSql()`
    WITH work AS (
      SELECT email, at FROM staff_actions
      UNION ALL SELECT lower(actor), at FROM status_events WHERE actor <> ''
    )
    SELECT s.email, s.name, s.role, s.active, count(w.at)::int AS month
    FROM staff s
    LEFT JOIN work w ON w.email = s.email
      AND w.at >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'
    GROUP BY s.email ORDER BY s.active DESC, s.name`;
  return rows.map((r) => ({ ...toPerson(r), month: Number(r.month) }));
}

/** One person's work: what they did here, plus their own status changes in the verification Sheet. */
export async function getProfile(email: string): Promise<Profile | null> {
  const sql = getSql();
  const [[person], [t], recent] = await Promise.all([
    sql`SELECT email, name, role, active FROM staff WHERE email = ${email}`,
    sql`
      WITH work AS (
        SELECT at, outcome FROM staff_actions WHERE email = ${email}
        UNION ALL SELECT at, to_status FROM status_events WHERE lower(actor) = ${email}
      ), dated AS (
        SELECT lower(trim(outcome)) AS outcome, at AT TIME ZONE 'Asia/Kolkata' AS at, now() AT TIME ZONE 'Asia/Kolkata' AS today
        FROM work WHERE at > now() - interval '32 days'
      )
      SELECT
        count(*) FILTER (WHERE at >= date_trunc('day', today))::int AS today_all,
        count(*) FILTER (WHERE at >= date_trunc('day', today) AND outcome = ANY(${VERIFIED_WORDS}::text[]))::int AS today_verified,
        count(*) FILTER (WHERE at >= date_trunc('day', today) AND outcome = 'rejected')::int AS today_rejected,
        count(*) FILTER (WHERE at >= date_trunc('week', today))::int AS week_all,
        count(*) FILTER (WHERE at >= date_trunc('week', today) AND outcome = ANY(${VERIFIED_WORDS}::text[]))::int AS week_verified,
        count(*) FILTER (WHERE at >= date_trunc('week', today) AND outcome = 'rejected')::int AS week_rejected,
        count(*) FILTER (WHERE at >= date_trunc('month', today))::int AS month_all,
        count(*) FILTER (WHERE at >= date_trunc('month', today) AND outcome = ANY(${VERIFIED_WORDS}::text[]))::int AS month_verified,
        count(*) FILTER (WHERE at >= date_trunc('month', today) AND outcome = 'rejected')::int AS month_rejected
      FROM dated`,
    sql`
      SELECT at, module, subject, detail, outcome FROM (
        SELECT at, module, subject, detail, outcome FROM staff_actions WHERE email = ${email}
        UNION ALL SELECT at, 'verification', uid, 'Status in the Sheet', to_status FROM status_events WHERE lower(actor) = ${email}
      ) w ORDER BY at DESC LIMIT 50`,
  ]);
  if (!person) return null;
  const tally = (p: Period): Tally => ({ verified: Number(t[`${p}_verified`]), rejected: Number(t[`${p}_rejected`]), all: Number(t[`${p}_all`]) });
  return {
    person: toPerson(person),
    tally: { today: tally("today"), week: tally("week"), month: tally("month") },
    recent: recent.map((r) => ({
      at: new Date(r.at as string).toISOString(),
      module: r.module as Work["module"],
      subject: String(r.subject),
      detail: String(r.detail),
      outcome: String(r.outcome),
    })),
  };
}

/** Notes finished work under the person who did it. The work itself is already saved, so a failure here is only logged. */
export async function recordWork(email: string, w: Omit<Work, "at">): Promise<void> {
  if (!email) return;
  try {
    await getSql()`INSERT INTO staff_actions (email, module, subject, detail, outcome) VALUES (${email}, ${w.module}, ${w.subject}, ${w.detail}, ${w.outcome})`;
  } catch (e) {
    console.error("recording staff work failed", e);
  }
}
