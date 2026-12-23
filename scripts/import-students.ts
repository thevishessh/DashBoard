// Copies the allow-listed student columns from the local workbook into the database.
// Run: npm run db:import
import { getSql } from "../src/lib/db/client";
import { syncStudents } from "../src/lib/db/students";
import { XlsxSource } from "../src/lib/data/xlsxSource";

async function main() {
  const result = await new XlsxSource().load();
  const written = await syncStudents(result);
  const [{ n }] = await getSql()`SELECT count(*)::int AS n FROM students`;
  console.log(`Imported ${written} students from ${result.audit.source}; the students table now holds ${n}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
