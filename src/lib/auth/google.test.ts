import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { readIdToken } from "./google";

const claims = { aud: "cid", iss: "https://accounts.google.com", exp: 2_000, nonce: "n", email: "A.Person@Uni.edu", email_verified: true, name: "A Person" };
const token = (over: object = {}) => `h.${Buffer.from(JSON.stringify({ ...claims, ...over })).toString("base64url")}.s`;
const read = (over?: object) => readIdToken(token(over), "n", "cid", 1_000_000);

describe("Google ID token", () => {
  it("gives the lower-case email", () => expect(read()).toEqual({ email: "a.person@uni.edu", name: "A Person" }));

  it("refuses another app, issuer, sign-in attempt, an old token or an unverified email", () => {
    for (const bad of [{ aud: "other" }, { iss: "https://evil.example" }, { nonce: "x" }, { nonce: undefined }, { exp: 999 }, { email_verified: false }, { email: undefined }])
      expect(read(bad)).toBeNull();
    expect(readIdToken("rubbish", "n", "cid")).toBeNull();
  });
});
