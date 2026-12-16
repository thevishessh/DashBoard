import "server-only";

// Talks to the Apps Script Web App bound to the Form's response Sheet (apps-script/form-verification/Code.gs).
// The token stays on the server; the browser only ever calls /api/staff/forms.

export function formScriptReady(): boolean {
  return Boolean(process.env.FORM_SCRIPT_URL && process.env.FORM_SCRIPT_TOKEN);
}

async function call<T>(init: { query?: Record<string, string>; body?: Record<string, unknown> }): Promise<T> {
  const url = new URL(process.env.FORM_SCRIPT_URL!);
  const token = process.env.FORM_SCRIPT_TOKEN!;
  if (!init.body) for (const [k, v] of Object.entries({ ...init.query, token })) url.searchParams.set(k, v);
  // Apps Script answers a POST with a redirect; fetch follows it with a GET, which returns the result.
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
    ...(init.body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...init.body, token }) }),
  });
  const text = await res.text();
  let data: { ok?: boolean; error?: string };
  try {
    data = JSON.parse(text);
  } catch {
    // An HTML page means the deployment is not public or the URL is wrong.
    throw new ScriptError("The Google script did not answer. Check the Web App deployment (Who has access: Anyone).");
  }
  if (!data.ok) throw new ScriptError(data.error ?? "The Google script returned an error.", true);
  return data as T;
}

export class ScriptError extends Error {
  constructor(message: string, readonly fromScript = false) {
    super(message);
  }
}

export const listSubmissions = () => call<{ students: unknown[] }>({ query: { action: "list" } }).then((d) => d.students);
export const getSubmission = (uid: string) => call<{ student: unknown }>({ query: { action: "student", uid } }).then((d) => d.student);
export const saveCheck = (b: { uid: string; document: string; status: string; remarks: string; staff: string; files: string[] }) =>
  call<{ document: unknown; status: string }>({ body: { action: "verify", ...b } });
