// Shapes returned by the Apps Script Web App, and the list filters. Safe for the browser.
import { fullCourse } from "@/lib/forms/course";
import { istToday } from "@/lib/metrics";

export const OVERALL_STATUSES = ["Pending", "In Progress", "Verified", "Rejected"] as const;
export type OverallStatus = (typeof OVERALL_STATUSES)[number];
export type DocStatus = "Pending" | "Verified" | "Rejected" | "Missing" | "Not applicable";

export interface SubmissionSummary {
  uid: string;
  name: string;
  /** One name per degree and its branch (courseOf), not what the student typed. */
  course: string;
  branch: string;
  level: string;
  submittedAt: string;
  status: OverallStatus;
  verified: number;
  applicable: number;
  submissions: number;
}

export interface SubmissionDoc {
  name: string;
  files: { id: string; name: string; url: string }[];
  status: DocStatus;
  remarks: string;
  verifiedBy: string;
  verifiedOn: string;
}

export interface SubmissionDetail {
  uid: string;
  details: Record<"uid" | "name" | "father" | "mother" | "dob" | "gender" | "mobile" | "course" | "branch" | "year" | "apaar" | "category" | "level", string>;
  submittedAt: string;
  folder: string;
  status: OverallStatus;
  documents: SubmissionDoc[];
  older: { submittedAt: string; documents: SubmissionDoc[] }[];
}

export interface SubmissionFilters {
  status?: OverallStatus | "";
  /** A whole course ("B.Tech") or one branch of it ("B.Tech CSE AI ML"). */
  course?: string;
  level?: string;
  search?: string;
  sort?: SubmissionSort;
}

export const SUBMISSION_SORTS = { newest: "Newest first", oldest: "Oldest first", name: "Name A to Z" } as const;
export type SubmissionSort = keyof typeof SUBMISSION_SORTS;

/** A sorted copy; newest first unless asked otherwise. Rows without a date go last. */
export function sortSubmissions(rows: SubmissionSummary[], sort: SubmissionSort = "newest"): SubmissionSummary[] {
  if (sort === "name") return [...rows].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  const dir = sort === "oldest" ? 1 : -1;
  return [...rows].sort((a, b) => (!a.submittedAt ? 1 : !b.submittedAt ? -1 : dir * a.submittedAt.localeCompare(b.submittedAt)));
}

/** "UG" or "PG" from the program-level answer, else the answer as given. */
export const levelOf = (s: string) => (/^\s*(pg|post)/i.test(s) ? "PG" : /^\s*(ug|under)/i.test(s) ? "UG" : s.trim());

export function filterSubmissions(rows: SubmissionSummary[], f: SubmissionFilters): SubmissionSummary[] {
  const q = (f.search ?? "").trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!f.status || r.status === f.status) &&
      (!f.course || r.course === f.course || fullCourse(r) === f.course) &&
      (!f.level || levelOf(r.level) === f.level) &&
      (!q || r.uid.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)),
  );
}

export const EXPORT_HEADERS = ["UID", "Name", "Course", "Branch", "UG/PG", "Submitted on", "Status", "Documents verified", "Documents not verified", "Total documents"];

/** One Excel row per student, in EXPORT_HEADERS order. Category is personal data and is never sent here. */
export const exportRow = (r: SubmissionSummary): (string | number)[] => [
  r.uid, r.name, r.course, r.branch, levelOf(r.level), r.submittedAt && istToday(Date.parse(r.submittedAt)), r.status, r.verified, r.applicable - r.verified, r.applicable,
];

export function countByOverall(rows: SubmissionSummary[]): Record<OverallStatus, number> {
  const out = { Pending: 0, "In Progress": 0, Verified: 0, Rejected: 0 };
  for (const r of rows) out[r.status] = (out[r.status] ?? 0) + 1;
  return out;
}
