import Dashboard from "@/components/shell/Dashboard";
import { redirect } from "next/navigation";
import { signInRequired } from "@/lib/auth/session";
import { getStaff } from "@/lib/auth/staff";
import { loadData } from "@/lib/data";
import { loadRecentEvents } from "@/lib/db/events";
import { readUrlState } from "@/lib/urlState";
import { MODULES } from "@/config/modules";
import type { Metadata } from "next";

// Always read the current file on request (cached in memory until it changes).
export const dynamic = "force-dynamic";

type Search = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Server-set title, so a reload of ?view=... does not show "Overview" (the streamed metadata wins over document.title).
export async function generateMetadata({ searchParams }: Search): Promise<Metadata> {
  const { view } = readUrlState(await searchParams);
  return { title: `${MODULES.find((m) => m.id === view)?.label ?? "Overview"} | Registrar Office` };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { view, filters, tab } = readUrlState(await searchParams);
  // Student names and UIDs are staff-only.
  const me = await getStaff();
  if (!me) redirect("/login?error=not-listed"); // the proxy sends signed-out visitors to /login; this one was taken off the list
  try {
    const [{ rows, audit }, events] = await Promise.all([loadData(), loadRecentEvents()]);
    // Only allow-listed StudentRow fields cross to the browser.
    return (
      <Dashboard
        rows={rows}
        audit={audit}
        initialView={view}
        initialFilters={filters}
        initialTab={tab}
        events={events}
        me={me.email ? me : null}
        canSignOut={signInRequired()}
        canSync={Boolean(process.env.APPS_SCRIPT_URL)}
      />
    );
  } catch (err) {
    return (
      <main className="mx-auto max-w-[60ch] px-5 py-24">
        <h1>The verification data could not be loaded</h1>
        <p className="mt-3 text-ink-2">{(err as Error).message}</p>
        <p className="mt-3 text-sm text-muted">
          Check that the workbook is in the project folder and is not open with a lock in Excel, then reload this page.
        </p>
      </main>
    );
  }
}
