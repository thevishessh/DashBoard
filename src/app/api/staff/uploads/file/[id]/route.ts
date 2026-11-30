import { getStaff } from "@/lib/auth/staff";
import { getFile } from "@/lib/uploads/repo";

export const dynamic = "force-dynamic";

// Staff only: streams one uploaded document from private storage. Never cached by browsers or CDNs.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getStaff())) return new Response("Sign in first.", { status: 401 });
  const raw = (await params).id;
  if (!/^\d{1,12}$/.test(raw)) return new Response("Not found", { status: 404 });
  const f = await getFile(Number(raw)).catch((e) => (console.error("getFile failed", e), null));
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(f.bytes), {
    headers: {
      "Content-Type": f.contentType,
      "Content-Disposition": `inline; filename="${f.name}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
