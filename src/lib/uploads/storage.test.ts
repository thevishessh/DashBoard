import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const put = vi.fn(async (pathname: string) => ({ pathname: `${pathname}-abc` }));
vi.mock("@vercel/blob", () => ({ put, get: vi.fn(), del: vi.fn() }));

const KEYS = ["BLOB_STORE_ID", "BLOB_READ_WRITE_TOKEN", "VERCEL"] as const;
afterEach(() => {
  for (const k of KEYS) delete process.env[k];
  put.mockClear();
});

describe("saveFile", () => {
  it("uses Blob when the store is connected via OIDC (BLOB_STORE_ID only)", async () => {
    process.env.VERCEL = "1";
    process.env.BLOB_STORE_ID = "store_123";
    const { saveFile } = await import("./storage");
    await expect(saveFile("uploads/X/tenth", new Uint8Array([1]), "image/jpeg")).resolves.toBe("uploads/X/tenth-abc");
    expect(put).toHaveBeenCalledOnce();
  });

  it("uses Blob with a read-write token", async () => {
    process.env.VERCEL = "1";
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_x";
    const { saveFile } = await import("./storage");
    await saveFile("uploads/X/tenth", new Uint8Array([1]), "image/jpeg");
    expect(put).toHaveBeenCalledOnce();
  });

  it("refuses on Vercel when no store is connected", async () => {
    process.env.VERCEL = "1";
    const { saveFile } = await import("./storage");
    await expect(saveFile("uploads/X/tenth", new Uint8Array([1]), "image/jpeg")).rejects.toThrow(/No Blob store connected/);
    expect(put).not.toHaveBeenCalled();
  });
});
