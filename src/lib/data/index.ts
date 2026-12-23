import "server-only";
import { stat } from "node:fs/promises";
import { DATA_SOURCE, XLSX_CONFIG } from "@/config/dataSource";
import { getSql } from "@/lib/db/client";
import { PostgresSource } from "./postgresSource";
import { XlsxSource } from "./xlsxSource";
import type { DataSource, LoadResult } from "./types";

export function getDataSource(): DataSource {
  if (DATA_SOURCE === "postgres") return new PostgresSource();
  return new XlsxSource();
}

// Parsing the workbook takes a few seconds; reuse it until the file changes.
// Kept on globalThis so dev-mode module reloads don't throw it away.
const store = globalThis as unknown as { __registrarCache?: { key: string; result: Promise<LoadResult> } };

/** When the student data was last synced into the database (ISO string); one tiny query. */
export async function lastSyncTime(): Promise<string> {
  const [m] = await getSql()`SELECT imported_at FROM import_meta WHERE id = 1`;
  return m ? new Date(m.imported_at as string).toISOString() : "never";
}

/** Forget the cached copy so the next page load reads fresh data (after "Sync now" or an incoming sync). */
export function invalidateData(): void {
  store.__registrarCache = undefined;
}

export async function loadData(): Promise<LoadResult> {
  let key: string = DATA_SOURCE;
  if (DATA_SOURCE === "xlsx") key += ":" + (await stat(XLSX_CONFIG.filePath)).mtimeMs;
  // Database: keyed by the time of the last sync, so a new sync is read on the very next request (every server instance).
  else key += ":" + (await lastSyncTime());
  const hit = store.__registrarCache;
  if (hit?.key === key) return hit.result;
  const result = getDataSource().load();
  store.__registrarCache = { key, result };
  result.catch(() => {
    if (store.__registrarCache?.result === result) store.__registrarCache = undefined;
  });
  return result;
}
