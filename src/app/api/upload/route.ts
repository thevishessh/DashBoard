import { NextResponse } from "next/server";
import { UID_PATTERN } from "@/config/columns";
import { UPLOAD_DOCS } from "@/config/queue";
import { MAX_UPLOAD_BYTES, sniffType } from "@/lib/uploads/check";
import { forStudent, saveUpload, studentAccess, studentUploads } from "@/lib/uploads/repo";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // the AI read can take a while

const UPLOAD_IDS = new Set<string>(UPLOAD_DOCS.map((d) => d.id));
const cleanUid = (v: unknown) => (typeof v === "string" ? v.trim().toUpperCase() : "");
const cleanPhone = (v: unknown) => (typeof v === "string" ? v.replace(/[\s-]/g, "").replace(/^(\+?91)(?=\d{10}$)/, "") : "");

const ACCESS_ERRORS = {
  not_in_list: "This UID is not in the document verification list. Visit the Registrar Office help desk.",
  wrong_phone: "This UID was registered with a different mobile number. Use that number, or visit the help desk.",
};

async function check(uid: string, phone: string) {
  if (!UID_PATTERN.test(uid)) return { error: "Enter your UID as printed on your ID card, for example 26ABCD1234." };
  if (!/^\d{10}$/.test(phone)) return { error: "Enter a 10 digit mobile number." };
  const a = await studentAccess(uid, phone);
  return a.ok ? { name: a.name } : { error: ACCESS_ERRORS[a.reason] };
}

const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });

// Public. JSON { uid, phone }: sign in and see the state of each document (no files, no extracted details).
// multipart { uid, phone, doc, file }: upload or replace one document.
export async function POST(req: Request) {
  try {
    if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
      if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 100_000) return fail("The file is larger than 4 MB.", 413);
      const form = await req.formData().catch(() => null);
      if (!form) return fail("The upload could not be read. Try again.", 400);
      const uid = cleanUid(form.get("uid")), phone = cleanPhone(form.get("phone")), doc = String(form.get("doc") ?? "");
      const file = form.get("file");
      const who = await check(uid, phone);
      if ("error" in who) return fail(who.error!, 403);
      if (!UPLOAD_IDS.has(doc)) return fail("Unknown document.");
      if (!(file instanceof File) || file.size === 0) return fail("Choose a photo or PDF of the document.");
      if (file.size > MAX_UPLOAD_BYTES) return fail("The file is larger than 4 MB. Take a photo instead of a scan, or compress the PDF.", 413);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = sniffType(bytes);
      if (!type) return fail("Only photos (JPG, PNG) or PDF files can be uploaded.");

      const r = await saveUpload(uid, doc, bytes, type, who.name);
      if (!r.ok)
        return fail(r.reason === "approved" ? "This document is already approved." : "Too many uploads for this document. Visit the help desk.", 409);
      return NextResponse.json(forStudent(await studentUploads(uid)), { status: 201 });
    }

    const body = await req.json().catch(() => ({}));
    const uid = cleanUid(body?.uid), phone = cleanPhone(body?.phone);
    const who = await check(uid, phone);
    if ("error" in who) return fail(who.error!, 403);
    return NextResponse.json(
      { firstName: who.name.split(/\s+/)[0], ...forStudent(await studentUploads(uid)) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("upload failed", e);
    return fail("Something went wrong on our side. Try again in a minute.", 503);
  }
}
