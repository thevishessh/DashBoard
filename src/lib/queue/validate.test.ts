import { describe, expect, it } from "vitest";
import { DOCUMENTS, queueDay } from "@/config/queue";
import { validateQueueEntry } from "./validate";

const required = DOCUMENTS.filter((d) => d.required).map((d) => d.id);

describe("validateQueueEntry", () => {
  it("accepts a UID, a phone and every required document", () => {
    const v = validateQueueEntry({ uid: " 26abcd1234 ", phone: "+91 98765-43210", docs: [...required, "ews", "bogus", "ews"] });
    expect(v).toEqual({ ok: true, value: { uid: "26ABCD1234", phone: "9876543210", docs: [...required, "ews"] } });
  });

  it("names the missing required documents", () => {
    const v = validateQueueEntry({ uid: "26ABCD1234", phone: "9876543210", docs: required.slice(1) });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errors.docs).toContain(DOCUMENTS[0].label);
  });

  it("rejects a bad UID and phone", () => {
    const v = validateQueueEntry({ uid: "1234", phone: "12345", docs: required });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(Object.keys(v.errors).sort()).toEqual(["phone", "uid"]);
  });
});

describe("queueDay", () => {
  it("uses India time, so 8 pm UTC is already the next day", () => {
    expect(queueDay(new Date("2026-11-30T20:00:00Z"))).toBe("2026-12-01");
  });
});
