import { describe, expect, it } from "vitest";
import { aiWarnings, namesMatch, sniffType, type AiReading } from "./check";

const bytes = (...b: (number | string)[]) =>
  new Uint8Array(b.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));

describe("sniffType", () => {
  it("knows PDF, JPEG, PNG and WEBP by their first bytes", () => {
    expect(sniffType(bytes("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(sniffType(bytes(0x89, "PNG", 0x0d, 0x0a))).toBe("image/png");
    expect(sniffType(bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe("image/webp");
  });
  it("rejects anything else, whatever the file is called", () => {
    expect(sniffType(bytes("<html>"))).toBeNull();
    expect(sniffType(bytes("MZ", 0x90, 0))).toBeNull();
  });
});

describe("namesMatch", () => {
  it("matches the same person with a missing middle name, case and dots", () => {
    expect(namesMatch("SHIFA KHAN", "Shifa  Khan")).toBe(true);
    expect(namesMatch("Rahul Kumar Sharma", "RAHUL SHARMA")).toBe(true);
    expect(namesMatch("A. P. J. Abdul Kalam", "Abdul Kalam")).toBe(true);
  });
  it("flags a different person and says nothing when no name was read", () => {
    expect(namesMatch("Rahul Sharma", "Rohit Sharma")).toBe(false);
    expect(namesMatch("Rahul Sharma", "")).toBeNull();
  });
});

describe("aiWarnings", () => {
  const ok: AiReading = {
    docType: "CBSE class 12 marksheet", isExpectedDocument: true, readable: true, studentName: "SHIFA KHAN",
    fatherName: "", dateOfBirth: "", rollNumber: "", year: "2025", issuedBy: "CBSE", problems: [],
  };
  it("is empty for a clear, matching document", () => {
    expect(aiWarnings(ok, "12th marksheet", "Shifa Khan")).toEqual([]);
  });
  it("explains an unclear photo, a wrong document and a name mismatch", () => {
    const w = aiWarnings({ ...ok, readable: false, isExpectedDocument: false, docType: "Aadhaar card", studentName: "Rohit Das" }, "12th marksheet", "Shifa Khan");
    expect(w).toHaveLength(3);
    expect(w[1]).toContain("Aadhaar card");
  });
});
