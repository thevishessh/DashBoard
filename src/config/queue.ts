// Documents for verification, used by the token form, the online upload and the staff screens.
// required: must have it to get a token / to finish online verification.
// upload: false -> shown only at the window, never uploaded (Aadhaar stays off our servers; photos are handed in).
export const DOCUMENTS = [
  { id: "m10", label: "10th marksheet and passing certificate", required: true, upload: true },
  { id: "m12", label: "12th marksheet", required: true, upload: true },
  { id: "tc", label: "Transfer certificate (TC)", required: true, upload: true },
  { id: "migration", label: "Migration certificate", required: true, upload: true },
  { id: "character", label: "Character certificate", required: true, upload: true },
  { id: "aadhaar", label: "Aadhaar card", required: true, upload: false },
  { id: "photos", label: "Passport-size photographs", required: true, upload: false },
  { id: "allotment", label: "Admission or seat allotment letter", required: true, upload: true },
  { id: "scorecard", label: "Entrance exam scorecard (JEE, CUET etc.)", required: false, upload: true },
  { id: "caste", label: "Caste certificate (SC, ST, OBC-NCL)", required: false, upload: true },
  { id: "ews", label: "EWS certificate", required: false, upload: true },
  { id: "income", label: "Income certificate", required: false, upload: true },
  { id: "domicile", label: "Domicile certificate", required: false, upload: true },
  { id: "gap", label: "Gap certificate or affidavit", required: false, upload: true },
  { id: "medical", label: "Medical fitness certificate", required: false, upload: true },
] as const;

export type DocId = (typeof DOCUMENTS)[number]["id"];
export const UPLOAD_DOCS = DOCUMENTS.filter((d) => d.upload);
export const docLabel = (id: string) => DOCUMENTS.find((d) => d.id === id)?.label ?? id;

export type QueueStatus = "waiting" | "serving" | "verified" | "absent";

/** Today's date in India, "YYYY-MM-DD": the queue restarts at token 1 each day. */
export const queueDay = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
