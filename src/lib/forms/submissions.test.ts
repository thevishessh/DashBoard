import { describe, expect, it } from "vitest";
import { countByOverall, filterSubmissions, levelOf, type SubmissionSummary } from "./submissions";

const row = (p: Partial<SubmissionSummary>): SubmissionSummary => ({
  uid: "26BCS1001",
  name: "Asha",
  course: "B.Tech",
  category: "General",
  level: "UG",
  submittedAt: "",
  status: "Pending",
  verified: 0,
  applicable: 11,
  submissions: 1,
  ...p,
});

const rows = [
  row({}),
  row({ uid: "26MBA2002", name: "Ravi Kumar", course: "MBA", level: "PG (Postgraduate)", status: "Verified" }),
  row({ uid: "26BCS1003", name: "Meena", status: "Rejected" }),
];

describe("form submissions list", () => {
  it("filters by status, course, level and search together", () => {
    expect(filterSubmissions(rows, { status: "Verified" }).map((r) => r.uid)).toEqual(["26MBA2002"]);
    expect(filterSubmissions(rows, { level: "PG" }).map((r) => r.uid)).toEqual(["26MBA2002"]);
    expect(filterSubmissions(rows, { course: "B.Tech", search: "meena" }).map((r) => r.uid)).toEqual(["26BCS1003"]);
    expect(filterSubmissions(rows, { search: "26bcs" })).toHaveLength(2);
    expect(filterSubmissions(rows, {})).toHaveLength(3);
  });

  it("reads UG/PG from free text", () => {
    expect(levelOf("Postgraduate")).toBe("PG");
    expect(levelOf(" ug ")).toBe("UG");
  });

  it("counts every overall status", () => {
    expect(countByOverall(rows)).toEqual({ Pending: 1, "In Progress": 0, Verified: 1, Rejected: 1 });
    expect(countByOverall([])).toEqual({ Pending: 0, "In Progress": 0, Verified: 0, Rejected: 0 });
  });
});
