import "server-only";
import ExcelJS from "exceljs";
import { parsePendingDocs } from "@/lib/data/parse";
import { withCheckDates, type StatusEvent } from "@/lib/activity";
import type { StudentRow } from "@/lib/data/types";
import { getSql } from "@/lib/db/client";
import { EXPORT_HEADERS, exportRow, type SubmissionSummary } from "@/lib/forms/submissions";
import { groupByStatus, istToday, kpis, missingDocuments, normalizeStatus, weeklyVerified } from "@/lib/metrics";
import { STATUS_LABELS } from "@/config/status";

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F3EC" } };

function table(ws: ExcelJS.Worksheet, startRow: number, headers: string[], rows: (string | number)[][], widths?: number[]) {
  const head = ws.getRow(startRow);
  headers.forEach((h, i) => {
    const c = head.getCell(i + 1);
    c.value = h;
    c.font = { bold: true };
    c.fill = HEADER_FILL;
  });
  rows.forEach((r, i) => ws.getRow(startRow + 1 + i).values = r);
  widths?.forEach((w, i) => (ws.getColumn(i + 1).width = Math.max(ws.getColumn(i + 1).width ?? 0, w)));
}

/** Verification report for one school (or all schools), for deans. `events` date the weekly counts, as on screen. */
export async function buildSchoolReport(all: StudentRow[], school: string, events: StatusEvent[]): Promise<ExcelJS.Workbook> {
  const rows = school ? all.filter((r) => r.institute === school) : all;
  const k = kpis(rows);
  const week = weeklyVerified(withCheckDates(rows, events));
  const wb = new ExcelJS.Workbook();
  wb.creator = "Registrar Office dashboard";

  const s = wb.addWorksheet("Summary");
  s.getCell("A1").value = `Document verification report: ${school || "All schools"}`;
  s.getCell("A1").font = { bold: true, size: 14 };
  s.getCell("A2").value = `Generated ${istToday()} from the Registrar Office dashboard`;
  table(
    s,
    4,
    ["Students", "Verified", "Pending", "Not verified", "Needs review", "Verified %", "Verified this week", "Verified last week"],
    [[k.total, k.counts.Verified, k.counts.Pending, k.counts["Not Verified"], k.counts.Unknown + k.counts.Blank, k.percent.Verified, week.thisWeek, week.lastWeek]],
    [12, 10, 10, 13, 13, 11, 18, 18],
  );
  const by = groupByStatus(rows, school ? "program" : "institute");
  s.getCell("A7").value = school ? "By program" : "By school";
  s.getCell("A7").font = { bold: true };
  table(
    s,
    8,
    [school ? "Program" : "School", "Students", "Verified", "Pending", "Not verified", "Needs review", "Verified %"],
    by.map((g) => [g.group, g.total, g.Verified, g.Pending, g["Not Verified"], g.Unknown + g.Blank, g.total ? Math.round((g.Verified / g.total) * 1000) / 10 : 0]),
    [55, 10, 10, 10, 13, 13, 11],
  );

  const st = wb.addWorksheet("Students");
  table(
    st,
    1,
    ["UID", "Name", "Program", "School", "Status", "Verified on", "Pending documents", "Documents due", "Fee status"],
    rows.map((r) => [
      r.uid, r.name, r.program, r.institute, STATUS_LABELS[normalizeStatus(r.rawStatus)], r.verifiedOn,
      parsePendingDocs(r.pendingDocs).join(", "), r.pendingDue, r.feeStatus,
    ]),
    [13, 28, 45, 40, 14, 12, 45, 13, 14],
  );
  st.views = [{ state: "frozen", ySplit: 1 }];
  st.autoFilter = { from: "A1", to: "I1" };

  const d = wb.addWorksheet("Pending documents");
  table(d, 1, ["Document", "Students"], missingDocuments(rows).map((x) => [x.doc, x.students]), [35, 10]);
  return wb;
}

/** The form submissions list as shown on screen, one row per student. */
export function buildSubmissionsReport(rows: SubmissionSummary[]): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Registrar Office dashboard";
  const ws = wb.addWorksheet("Submissions");
  table(ws, 1, EXPORT_HEADERS, rows.map(exportRow), [13, 28, 12, 32, 8, 13, 13, 19, 22, 16]);
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: "A1", to: "J1" };
  return wb;
}

/** Everything the dashboard stores except ID cards, which live in their own Sheet (no workbook personal data beyond the allow-list). */
export async function buildBackup(): Promise<ExcelJS.Workbook> {
  const sql = getSql();
  const [students, requests, history, changes, staff, work] = await Promise.all([
    sql`SELECT * FROM students ORDER BY uid`,
    sql`SELECT * FROM requests ORDER BY id`,
    sql`SELECT * FROM request_events ORDER BY id`,
    sql`SELECT * FROM status_events ORDER BY id`,
    sql`SELECT * FROM staff ORDER BY email`,
    sql`SELECT * FROM staff_actions ORDER BY id`,
  ]);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Registrar Office dashboard backup";
  const add = (name: string, data: Record<string, unknown>[]) => {
    const ws = wb.addWorksheet(name);
    const cols = data.length ? Object.keys(data[0]).filter((c) => c !== "ip_hash") : [];
    table(ws, 1, cols, data.map((r) => cols.map((c) => (r[c] instanceof Date ? (r[c] as Date).toISOString() : (r[c] as string | number) ?? ""))));
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };
  add("Students", students);
  add("Complaints", requests);
  add("Complaint history", history);
  add("Status changes", changes);
  add("Staff", staff);
  add("Staff work", work);
  return wb;
}

export async function toBuffer(wb: ExcelJS.Workbook): Promise<Buffer> {
  return Buffer.from(await wb.xlsx.writeBuffer());
}
