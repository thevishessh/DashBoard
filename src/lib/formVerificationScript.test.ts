// Tests the pure helpers of the Apps Script (apps-script/form-verification/Code.gs) by loading it in a sandbox.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

const ctx: Record<string, any> = {};
vm.runInNewContext(readFileSync("apps-script/form-verification/Code.gs", "utf8"), ctx);
const { normalize_, mapColumns_, fileIds_, documentsOf_, overallStatus_, safeText_ } = ctx;

const HEADERS = [
  "Timestamp",
  "1. Student UID",
  "2. Full Name (as on 10th marksheet)",
  "3. Father's Name",
  "4. Mother's Name",
  "Course",
  "10. 10th Marksheet",
  "12th Marksheet",
  "Father's Aadhaar",
  "Anti-Ragging Undertaking/Affidavit",
  "Category",
  "Caste Certificate",
  "Are you a UG or PG student?",
  "Graduation Marksheets",
  "Gap Certificate (optional)",
  "Gap Certificate",
];
const link = (id: string) => `https://drive.google.com/open?id=${id}`;
const ID = "1AbCdEfGhIjKlMn";

describe("form verification script", () => {
  it("ignores question numbers and punctuation", () => {
    expect(normalize_("10. 10th Marksheet")).toBe("10th marksheet");
    expect(normalize_("3) Father’s Aadhaar")).toBe("fathers aadhaar");
  });

  it("finds columns by header text, both Gap Certificate columns included", () => {
    const m = mapColumns_(HEADERS);
    expect(m.fields.uid).toBe(1);
    expect(m.fields.father).toBe(3);
    expect(m.fields.category).toBe(10);
    const doc = (n: string) => m.docs.find((d: any) => d.doc.name === n).cols;
    expect(doc("10th Marksheet")).toEqual([6]);
    expect(doc("Father's Aadhaar")).toEqual([8]);
    expect(doc("Anti-Ragging Undertaking")).toEqual([9]);
    expect(doc("Gap Certificate")).toEqual([14, 15]);
  });

  it("reads Drive ids from upload answers", () => {
    expect(fileIds_(`${link(ID)}, https://drive.google.com/file/d/${ID}2/view`)).toEqual([ID, `${ID}2`]);
    expect(fileIds_("")).toEqual([]);
  });

  const row = (category: string, level: string) => {
    const r = Array(HEADERS.length).fill("");
    r[1] = "26BCS1234";
    r[6] = link(ID);
    r[7] = link(ID + "x");
    r[10] = category;
    r[12] = level;
    return r;
  };

  it("marks conditional documents Not applicable and required ones Missing", () => {
    const docs = documentsOf_(row("General", "UG"), mapColumns_(HEADERS), {}, 1000);
    const st = (n: string) => docs.find((d: any) => d.name === n).status;
    expect(st("10th Marksheet")).toBe("Pending");
    expect(st("Father's Aadhaar")).toBe("Missing");
    expect(st("Caste Certificate")).toBe("Not applicable");
    expect(st("Graduation Marksheets")).toBe("Not applicable");
    expect(st("Gap Certificate")).toBe("Not applicable");
    expect(docs.find((d: any) => d.name === "Character Certificate")).toBeUndefined(); // not asked in the Form
    const pg = documentsOf_(row("OBC", "PG"), mapColumns_(HEADERS), {}, 1000);
    expect(pg.find((d: any) => d.name === "Caste Certificate").status).toBe("Missing");
    expect(pg.find((d: any) => d.name === "Graduation Marksheets").status).toBe("Missing");
  });

  it("ignores checks made before a newer submission", () => {
    const checks = { "10th Marksheet": { status: "Verified", remarks: "", by: "A", at: 500 } };
    const docs = documentsOf_(row("General", "UG"), mapColumns_(HEADERS), checks, 1000);
    expect(docs.find((d: any) => d.name === "10th Marksheet").status).toBe("Pending");
  });

  it("keeps a check while the same file is there, even after an edited response", () => {
    const map = mapColumns_(HEADERS);
    const same = { "10th Marksheet": { status: "Verified", remarks: "", by: "A", at: 500, files: ID } };
    expect(documentsOf_(row("General", "UG"), map, same, 1000).find((d: any) => d.name === "10th Marksheet").status).toBe("Verified");
    const changed = { "10th Marksheet": { status: "Verified", remarks: "", by: "A", at: 500, files: "someOtherFileId1" } };
    expect(documentsOf_(row("General", "UG"), map, changed, 1000).find((d: any) => d.name === "10th Marksheet").status).toBe("Pending");
  });

  it("rolls documents up into an overall status", () => {
    const s = (...st: string[]) => overallStatus_(st.map((status) => ({ status })));
    expect(s("Pending", "Missing", "Not applicable")).toBe("Pending");
    expect(s("Verified", "Pending")).toBe("In Progress");
    expect(s("Verified", "Missing")).toBe("In Progress");
    expect(s("Verified", "Verified", "Not applicable")).toBe("Verified");
    expect(s("Verified", "Rejected")).toBe("Rejected");
  });

  it("stops remarks becoming formulas", () => {
    expect(safeText_("=HYPERLINK(1)", 500)).toBe("'=HYPERLINK(1)");
    expect(safeText_("  ok  ", 500)).toBe("ok");
  });
});
