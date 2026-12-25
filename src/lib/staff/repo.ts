import "server-only";
import { STATUS_ALIASES } from "@/config/status";
import { getSql } from "@/lib/db/client";
import type { Activity, Period, Person, PersonRow, Profile, Tally, Work } from "./person";

export type { Person } from "./person";

/** Every spelling the dashboard counts as Verified. */
const VERIFIED_WORDS = Object.keys(STATUS_ALIASES).filter((w) => STATUS_ALIASES[w] === "Verified");

/** Everything anyone did: work in the dashboard, and status changes made in the verification Sheet. */
const allWork = () => getSql()`
  SELECT email, at, module, subject, detail, outcome FROM staff_actions
  UNION ALL
  SELECT lower(actor), at, 'verification', uid, 'Status in the Sheet, was ' || COALESCE(NULLIF(trim(from_status), ''), 'blank'), COALESCE(NULLIF(trim(to_status), ''), 'Blank') FROM status_events`;

const toWork = (r: Record<string, unknown>): Work => ({
  at: new Date(r.at as string).toISOString(),
  module: r.module as Work["module"],
  subject: String(r.subject),
  detail: String(r.detail),
  outcome: String(r.outcome),
});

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
    WITH work AS (SELECT * FROM (${allWork()}) a WHERE module <> 'downloads')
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
        SELECT at, outcome FROM (${allWork()}) a WHERE email = ${email} AND module <> 'downloads'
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
    sql`SELECT * FROM (${allWork()}) a WHERE email = ${email} ORDER BY at DESC LIMIT 50`,
  ]);
  if (!person) return null;
  const tally = (p: Period): Tally => ({ verified: Number(t[`${p}_verified`]), rejected: Number(t[`${p}_rejected`]), all: Number(t[`${p}_all`]) });
  return {
    person: toPerson(person),
    tally: { today: tally("today"), week: tally("week"), month: tally("month") },
    recent: recent.map(toWork),
  };
}

const ACTIVITY_LIMIT = 300;

/** Everyone's work in a period, newest first, with a count per person. `email` and `module` narrow only the list. */
export async function getActivity(f: { period: Period | "all"; email: string; module: string }): Promise<Activity> {
  const sql = getSql();
  const unit = { today: "day", week: "week", month: "month", all: "" }[f.period];
  const work = () => sql`
    SELECT * FROM (${allWork()}) a
    WHERE ${unit}::text = '' OR at >= date_trunc(NULLIF(${unit}::text, ''), now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'`;
  const [people, list] = await Promise.all([
    sql`
      WITH work AS (${work()})
      SELECT COALESCE(s.email, w.email) AS email, COALESCE(s.name, w.email) AS name,
        count(*) FILTER (WHERE module = 'forms')::int AS forms,
        count(DISTINCT subject) FILTER (WHERE module = 'forms')::int AS form_students,
        count(*) FILTER (WHERE module = 'verification')::int AS verification,
        count(*) FILTER (WHERE module = 'complaints')::int AS complaints,
        count(*) FILTER (WHERE module IN ('staff', 'downloads'))::int AS other,
        max(at) AS last
      FROM (SELECT * FROM staff WHERE active OR email IN (SELECT email FROM work)) s
      FULL JOIN (SELECT * FROM work WHERE email <> '') w ON w.email = s.email
      GROUP BY 1, 2 ORDER BY count(at) DESC, 2`,
    sql`
      SELECT w.*, COALESCE(s.name, w.email) AS name FROM (${work()}) w LEFT JOIN staff s ON s.email = w.email
      WHERE (${f.email}::text = '' OR w.email = ${f.email}) AND (${f.module}::text = '' OR w.module = ${f.module})
      ORDER BY at DESC LIMIT ${ACTIVITY_LIMIT + 1}`,
  ]);
  return {
    people: people.map((r) => ({
      email: String(r.email),
      name: String(r.name),
      forms: Number(r.forms),
      formStudents: Number(r.form_students),
      verification: Number(r.verification),
      complaints: Number(r.complaints),
      other: Number(r.other),
      last: r.last ? new Date(r.last as string).toISOString() : "",
    })),
    work: list.slice(0, ACTIVITY_LIMIT).map((r) => ({ ...toWork(r), email: String(r.email), name: String(r.name) })),
    more: list.length > ACTIVITY_LIMIT,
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
