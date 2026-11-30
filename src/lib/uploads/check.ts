// Pure checks for uploaded documents. No I/O; unit-tested.

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel functions accept 4.5 MB bodies; the browser shrinks photos well below this.
export const MAX_ATTEMPTS = 15; // per document, protects the AI quota from endless re-uploads

/** Real file type from the first bytes; the browser's own label can be wrong or forged. */
export function sniffType(b: Uint8Array): "application/pdf" | "image/jpeg" | "image/png" | "image/webp" | null {
  const s = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (s(0, 4) === "%PDF") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && s(1, 3) === "PNG") return "image/png";
  if (s(0, 4) === "RIFF" && s(8, 4) === "WEBP") return "image/webp";
  return null;
}

const words = (n: string) =>
  n.toUpperCase().replace(/[^A-Z\s]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !["MR", "MS", "MISS", "KUMAR", "KUMARI"].includes(w));

/**
 * Does the name printed on a document belong to the student in our list?
 * Every word of the shorter name must appear in the longer one, so a missing middle name still matches.
 * null when the document shows no readable name.
 */
export function namesMatch(listName: string, docName: string): boolean | null {
  const a = words(listName), b = words(docName);
  if (!b.length || !a.length) return null;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.every((w) => long.includes(w));
}

export interface AiReading {
  docType: string;
  isExpectedDocument: boolean;
  readable: boolean;
  studentName: string;
  fatherName: string;
  dateOfBirth: string;
  rollNumber: string;
  year: string;
  issuedBy: string;
  problems: string[];
}

/** Turns what the AI read into short warnings for staff and the student. Empty list = nothing to flag. */
export function aiWarnings(r: AiReading, expectedLabel: string, listName: string): string[] {
  const w: string[] = [];
  if (!r.readable) w.push("The photo is unclear or cut off");
  if (!r.isExpectedDocument) w.push(`This does not look like a ${expectedLabel}${r.docType ? ` (looks like: ${r.docType})` : ""}`);
  const m = namesMatch(listName, r.studentName);
  if (m === false) w.push(`Name on document "${r.studentName}" differs from records "${listName}"`);
  for (const p of r.problems ?? []) if (p && w.length < 6) w.push(p);
  return w;
}
