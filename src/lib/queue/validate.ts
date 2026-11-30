// Pure validation for the queue form. No I/O; unit-tested.
import { UID_PATTERN } from "@/config/columns";
import { DOCUMENTS } from "@/config/queue";

export interface QueueEntry {
  uid: string;
  phone: string;
  docs: string[];
}

export type QueueErrors = Partial<Record<keyof QueueEntry, string>>;

const IDS = new Set<string>(DOCUMENTS.map((d) => d.id));

export function validateQueueEntry(input: Record<string, unknown>):
  | { ok: true; value: QueueEntry }
  | { ok: false; errors: QueueErrors } {
  const uid = (typeof input.uid === "string" ? input.uid : "").trim().toUpperCase();
  const phone = (typeof input.phone === "string" ? input.phone : "").replace(/[\s-]/g, "").replace(/^(\+?91)(?=\d{10}$)/, "");
  const docs = Array.isArray(input.docs) ? [...new Set(input.docs.filter((d): d is string => typeof d === "string" && IDS.has(d)))] : [];
  const errors: QueueErrors = {};

  if (!UID_PATTERN.test(uid)) errors.uid = "Enter your UID as printed on your ID card, for example 26ABCD1234.";
  if (!/^\d{10}$/.test(phone)) errors.phone = "Enter a 10 digit mobile number.";
  const missing = DOCUMENTS.filter((d) => d.required && !docs.includes(d.id));
  if (missing.length) errors.docs = `Bring these before taking a token: ${missing.map((d) => d.label).join(", ")}.`;

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { uid, phone, docs } };
}
