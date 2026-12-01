import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { del, get, put } from "@vercel/blob";
import { getStaff } from "@/lib/auth/staff";
import { getSql } from "@/lib/db/client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Setup check | Registrar Office" };

type Check = { name: string; ok: boolean; detail: string; fix?: string };

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);

async function checks(): Promise<Check[]> {
  const out: Check[] = [];

  try {
    const [r] = await getSql()`SELECT to_regclass('doc_uploads') IS NOT NULL AS uploads, to_regclass('queue_tokens') IS NOT NULL AS queue`;
    out.push({ name: "Database tables", ok: r.uploads && r.queue, detail: `uploads ${r.uploads ? "ready" : "missing"}, queue ${r.queue ? "ready" : "missing"}`, fix: "Run npm run db:setup" });
  } catch (e) {
    out.push({ name: "Database", ok: false, detail: msg(e), fix: "Check DATABASE_URL in Vercel environment variables" });
  }

  const via = process.env.BLOB_STORE_ID ? "BLOB_STORE_ID (OIDC)" : process.env.BLOB_READ_WRITE_TOKEN ? "BLOB_READ_WRITE_TOKEN" : "";
  const token = Boolean(via);
  out.push({
    name: "Blob store connection",
    ok: token,
    detail: token ? `connected via ${via}` : "neither BLOB_STORE_ID nor BLOB_READ_WRITE_TOKEN is set in this deployment",
    fix: "Storage → Blob store → Connect Project (Production), then Redeploy",
  });
  if (token) {
    // Write, read back and delete a tiny private file: proves uploads will work.
    try {
      const p = await put("setup-check/test.txt", "ok", { access: "private", addRandomSuffix: true, contentType: "text/plain" });
      const g = await get(p.pathname, { access: "private" });
      const back = g?.statusCode === 200 ? await new Response(g.stream).text() : "";
      await del(p.pathname);
      out.push({ name: "Blob private write, read, delete", ok: back === "ok", detail: back === "ok" ? "works" : "file written but could not be read back" });
    } catch (e) {
      out.push({ name: "Blob private write, read, delete", ok: false, detail: msg(e), fix: "If the store was created as Public, create a Private Blob store and connect it instead, then Redeploy" });
    }
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    out.push({ name: "Gemini key (GEMINI_API_KEY)", ok: false, detail: "not set in this deployment", fix: "Settings → Environment Variables → add for Production, then Redeploy" });
  } else {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(10_000) });
      out.push({ name: "Gemini key (GEMINI_API_KEY)", ok: r.ok, detail: r.ok ? "accepted by Google" : `Google answered ${r.status}`, fix: "Check the key in Google AI Studio" });
    } catch (e) {
      out.push({ name: "Gemini key (GEMINI_API_KEY)", ok: false, detail: msg(e) });
    }
  }
  return out;
}

// Staff only: shows whether this deployment has everything online verification needs.
export default async function SetupPage() {
  if (!(await getStaff())) notFound();
  const list = await checks();
  return (
    <main className="mx-auto max-w-[44rem] px-5 py-10">
      <a href="/?view=uploads" className="btn btn--quiet">Back to online verification</a>
      <h1 className="mt-6">Setup check</h1>
      <p className="mt-1 text-sm text-muted">Deployment {process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local"} · checked {new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
      <ul className="mt-6 divide-y divide-rule rounded-card border border-rule bg-paper">
        {list.map((c) => (
          <li key={c.name} className="p-4">
            <p className="flex gap-2 font-medium"><span aria-hidden>{c.ok ? "✅" : "❌"}</span>{c.name}</p>
            <p className="mt-1 text-sm text-ink-2">{c.detail}</p>
            {!c.ok && c.fix && <p className="mt-1 text-sm text-error">Fix: {c.fix}</p>}
          </li>
        ))}
      </ul>
    </main>
  );
}
