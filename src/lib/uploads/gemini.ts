import "server-only";
import type { AiReading } from "./check";

// Reads one document image/PDF with Google Gemini and returns the printed fields as JSON.
// GEMINI_API_KEY turns it on; GEMINI_MODEL picks the model.
export const aiEnabled = () => Boolean(process.env.GEMINI_API_KEY);
// Busy (503), over quota (429) or retired (404) on one model -> try the next. GEMINI_MODEL, if set, is tried first.
const models = () => [...new Set([process.env.GEMINI_MODEL, "gemini-3.8-flash", "gemini-flash-latest", "gemini-flash-lite-latest"].filter(Boolean))] as string[];
const RETRY = new Set([404, 429, 503]);

const SCHEMA = {
  type: "OBJECT",
  properties: {
    docType: { type: "STRING", description: "What this document is, in a few words, e.g. 'CBSE class 12 marksheet'" },
    isExpectedDocument: { type: "BOOLEAN" },
    readable: { type: "BOOLEAN", description: "false if blurry, dark, cut off or the key text cannot be read" },
    studentName: { type: "STRING" },
    fatherName: { type: "STRING" },
    dateOfBirth: { type: "STRING", description: "DD-MM-YYYY" },
    rollNumber: { type: "STRING" },
    year: { type: "STRING", description: "Year of passing or issue" },
    issuedBy: { type: "STRING", description: "Board, school or authority that issued it" },
    problems: { type: "ARRAY", items: { type: "STRING" }, description: "Short notes a verifier should look at, e.g. missing signature or stamp, overwriting, photocopy of a photocopy" },
  },
  required: ["docType", "isExpectedDocument", "readable", "studentName", "fatherName", "dateOfBirth", "rollNumber", "year", "issuedBy", "problems"],
};

export async function readDocument(bytes: Uint8Array, mimeType: string, expectedLabel: string): Promise<AiReading> {
  const prompt = [
    "You help a university registrar office in India pre-check admission documents uploaded by students.",
    `The student says this file is: "${expectedLabel}".`,
    "Copy each field exactly as printed. If a field is not on the document or cannot be read, return an empty string. Never guess.",
    "Set isExpectedDocument to false if the file is a different document, a blank page, or a screenshot of something else.",
    "List only real, visible problems in 'problems'; return an empty list when there are none. Keep each under 12 words.",
  ].join("\n");

  const payload = JSON.stringify({
    contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: Buffer.from(bytes).toString("base64") } }] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: SCHEMA },
  });
  let res: Response | null = null;
  for (const m of models()) {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
      body: payload,
      signal: AbortSignal.timeout(18_000), // 3 models x 18 s stays inside the route's 60 s limit
    });
    if (!RETRY.has(res.status)) break;
  }
  if (!res!.ok) throw new Error(`Gemini ${res!.status}: ${(await res!.text()).slice(0, 300)}`);
  const body = await res!.json();
  const text = body?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  const r = JSON.parse(text) as AiReading;
  if (typeof r.readable !== "boolean" || typeof r.isExpectedDocument !== "boolean") throw new Error("Gemini returned an unexpected shape");
  return { ...r, problems: Array.isArray(r.problems) ? r.problems.slice(0, 6) : [] };
}
