import { describe, expect, it } from "vitest";
import { validatePerson } from "./person";

const p = { email: " Neha@Uni.edu ", name: " Neha  Sharma ", role: "staff", active: true };

describe("validatePerson", () => {
  it("tidies the email and name", () => expect(validatePerson(p)).toEqual({ ok: true, value: { email: "neha@uni.edu", name: "Neha Sharma", role: "staff", active: true } }));
  it("refuses bad input", () => {
    for (const bad of [{ email: "neha" }, { email: "a@b.c, d@e.fr" }, { name: " " }, { name: "x".repeat(61) }, { role: "owner" }, { active: "yes" }])
      expect(validatePerson({ ...p, ...bad }).ok).toBe(false);
    expect(validatePerson(null).ok).toBe(false);
  });
});
