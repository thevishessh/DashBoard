import { describe, expect, it } from "vitest";
import { countByOverall, EXPORT_HEADERS, exportRow, filterSubmissions, levelOf, sortSubmissions, type SubmissionSummary } from "./submissions";

const row = (p: Partial<SubmissionSummary>): SubmissionSummary => ({
  uid: "26BCS1001",
  name: "Asha",
  course: "B.Tech",
  branch: "CSE",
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
  row({ uid: "26MBA2002", name: "Ravi Kumar", course: "MBA", branch: "FinTech", level: "PG (Postgraduate)", status: "Verified" }),
  row({ uid: "26BCS1003", name: "Meena", status: "Rejected" }),
];

describe("form submissions list", () => {
  it("filters by status, course, level and search together", () => {
    expect(filterSubmissions(rows, { status: "Verified" }).map((r) => r.uid)).toEqual(["26MBA2002"]);
    expect(filterSubmissions(rows, { level: "PG" }).map((r) => r.uid)).toEqual(["26MBA2002"]);
    expect(filterSubmissions(rows, { course: "B.Tech", search: "meena" }).map((r) => r.uid)).toEqual(["26BCS1003"]);
    expect(filterSubmissions(rows, { course: "MBA FinTech" }).map((r) => r.uid)).toEqual(["26MBA2002"]);
    expect(filterSubmissions(rows, { course: "B.Tech ECE" })).toEqual([]);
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

  it("exports one row per student with the IST date", () => {
    const out = exportRow(row({ submittedAt: "2026-12-16T20:00:00.000Z", verified: 4 }));
    expect(out).toEqual(["26BCS1001", "Asha", "B.Tech", "CSE", "UG", "2026-12-17", "Pending", 4, 7, 11]);
    expect(out).toHaveLength(EXPORT_HEADERS.length);
    expect(exportRow(row({}))[5]).toBe("");
  });

  it("sorts newest first by default, undated rows last", () => {
    const dated = [
      row({ uid: "A", name: "zoya", submittedAt: "2026-12-10T05:00:00.000Z" }),
      row({ uid: "B", name: "Bina", submittedAt: "" }),
      row({ uid: "C", name: "amit", submittedAt: "2026-12-16T05:00:00.000Z" }),
    ];
    expect(sortSubmissions(dated).map((r) => r.uid)).toEqual(["C", "A", "B"]);
    expect(sortSubmissions(dated, "oldest").map((r) => r.uid)).toEqual(["A", "C", "B"]);
    expect(sortSubmissions(dated, "name").map((r) => r.uid)).toEqual(["C", "B", "A"]);
    expect(dated.map((r) => r.uid)).toEqual(["A", "B", "C"]);
  });
});
