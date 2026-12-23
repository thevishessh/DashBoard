import { describe, expect, it } from "vitest";
import { createSession, googleLogin, safeEqual, safeNext, sessionSecret, signInRequired, verifySession } from "./session";

describe("dashboard session", () => {
  it("accepts its own token until it expires", async () => {
    const t = await createSession("s3cret", "", 1_000);
    expect(await verifySession(t, "s3cret", 2_000)).toEqual({ email: "" });
    expect(await verifySession(t, "s3cret", 1_000 + 31 * 86_400_000)).toBeNull();
  });

  it("carries the person's email and refuses a changed one", async () => {
    const t = await createSession("s3cret", "neha@uni.edu", 1_000);
    expect(await verifySession(t, "s3cret", 2_000)).toEqual({ email: "neha@uni.edu" });
    const [exp, , sig] = t.split(".");
    expect(await verifySession(`${exp}.${Buffer.from("boss@uni.edu").toString("base64url")}.${sig}`, "s3cret", 2_000)).toBeNull();
    expect(await verifySession(`${exp}.${sig}`, "s3cret", 2_000)).toBeNull();
  });

  it("returns only to pages of this site", () => {
    expect(safeNext("/?view=forms")).toBe("/?view=forms");
    for (const bad of ["//evil.example", "/\\evil.example", "/\t/evil.example", "https://evil.example", null]) expect(safeNext(bad)).toBe("/");
  });

  it("turns on Google sign-in only with its own signing secret, and never runs open half set up", () => {
    expect(googleLogin({ GOOGLE_CLIENT_ID: "i", GOOGLE_CLIENT_SECRET: "s", DASHBOARD_PASSWORD: "p" })).toBe(false);
    expect(googleLogin({ GOOGLE_CLIENT_ID: "i", GOOGLE_CLIENT_SECRET: "s", AUTH_SECRET: "a" })).toBe(true);
    expect(signInRequired({ GOOGLE_CLIENT_ID: "i" })).toBe(true);
    expect(signInRequired({})).toBe(false);
  });

  it("rejects tampered, foreign or empty tokens", async () => {
    const t = await createSession("s3cret", "", 1_000);
    const [exp, sig] = t.split(".");
    expect(await verifySession(`${Number(exp) + 1}.${sig}`, "s3cret", 2_000)).toBeNull();
    expect(await verifySession(t, "other", 2_000)).toBeNull();
    expect(await verifySession(undefined, "s3cret")).toBeNull();
    expect(await verifySession("garbage", "s3cret")).toBeNull();
    expect(await verifySession(t, "", 2_000)).toBeNull();
  });

  it("compares strings safely", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });

  it("derives the signing secret", () => {
    expect(sessionSecret({ AUTH_SECRET: "x", DASHBOARD_PASSWORD: "p" })).toBe("x");
    expect(sessionSecret({ DASHBOARD_PASSWORD: "p" })).toBe("pw:p");
    expect(sessionSecret({})).toBe("");
  });
});
