import ExcelJS from "exceljs";
import { expect, it, vi } from "vitest";
import { MASTER_COLUMNS } from "@/config/columns";
import { parseDueDate } from "./parse";

vi.mock("server-only", () => ({}));
const { parseWorkbook } = await import("./xlsxSource");

const master = (wb: ExcelJS.Workbook, name: string, rows: Partial<Record<keyof typeof MASTER_COLUMNS, unknown>>[]) => {
  const keys = Object.keys(MASTER_COLUMNS) as (keyof typeof MASTER_COLUMNS)[];
  const ws = wb.addWorksheet(name);
  ws.addRow(["AccountNo", ...keys.map((k) => MASTER_COLUMNS[k])]);
  for (const r of rows) ws.addRow(["1", ...keys.map((k) => r[k] ?? "")]);
};

it("takes each student once, with the status from the program tab", () => {
  const wb = new ExcelJS.Workbook();
  master(wb, "Student As on 25.12.2026", [
    { uid: "26ABCD0001", name: "First", cachedStatus: "Pending" },
    { uid: "26abcd0001", name: "Again" }, // listed twice: the first row counts
    { uid: "26ABCD0002", name: "Second", cachedStatus: "Verified" },
    { uid: "26ABCD0003", name: "Third" },
  ]);
  const tab = wb.addWorksheet("BTech");
  tab.addRow(["Title"]);
  tab.addRow(["S.No", "Name", "UID", "Pending Documents", "Verification Status", "Date of Verification", "Date of Pending Documents Submission"]);
  tab.addRow([1, "", "26ABCD0001", "TC", "Verified", new Date(Date.UTC(2026, 10, 20)), new Date(Date.UTC(2099, 2, 1))]);
  tab.addRow([2, "", "26ABCD0002", "", ""]); // emptied in the tab: the master's saved word is old

  const { rows, audit } = parseWorkbook(wb, "test");
  expect(rows.map((r) => [r.uid, r.name, r.rawStatus])).toEqual([
    ["26ABCD0001", "First", "Verified"],
    ["26ABCD0002", "Second", ""],
    ["26ABCD0003", "Third", ""],
  ]);
  expect(rows[0]).toMatchObject({ pendingDocs: "TC", verifiedOn: "2026-11-20", pendingDue: "2099-03-01" });
  expect(audit).toMatchObject({ rowCount: 3, programTabCount: 1, staleCacheRows: 2, rowsWithoutProgramTab: 1 });
});

it("says so when the master tab is missing", () => {
  expect(() => parseWorkbook(new ExcelJS.Workbook(), "test")).toThrow(/Student As on/);
});

it("keeps a due date that lies ahead", () => {
  expect(parseDueDate("01/03/2099")).toBe("2099-03-01");
});
