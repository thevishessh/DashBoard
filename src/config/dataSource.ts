// The ONE switch for where student data comes from.
//   xlsx      read the workbook in data/ (local use)
//   postgres  read the students imported into the database (online deployment; the workbook is never uploaded)
// Set DATA_SOURCE in the environment; locally it defaults to xlsx.
import path from "node:path";

export type DataSourceKind = "xlsx" | "postgres";

export const DATA_SOURCE: DataSourceKind =
  (process.env.DATA_SOURCE as DataSourceKind | undefined) ?? "xlsx";

export const XLSX_CONFIG = {
  filePath: process.env.XLSX_PATH ?? path.join(process.cwd(), "data", "Verification Student 2026.xlsx"),
};
