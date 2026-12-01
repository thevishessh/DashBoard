import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";

// Files live in a PRIVATE Vercel Blob store: no public link exists, staff read them through our API.
// A store connected to the project gives either BLOB_STORE_ID (OIDC, the default for new private stores) or
// BLOB_READ_WRITE_TOKEN (older stores); @vercel/blob picks up whichever is there.
// shortcut: with neither, files go to ./.uploads on this computer (local testing only); never on Vercel.
export const blobConfigured = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
const useBlob = blobConfigured;
const LOCAL = path.join(process.cwd(), ".uploads");

function assertStorage() {
  if (!useBlob() && process.env.VERCEL) throw new Error("No Blob store connected (BLOB_STORE_ID / BLOB_READ_WRITE_TOKEN not set): connect a Blob store to the project.");
}

export async function saveFile(pathname: string, bytes: Uint8Array, contentType: string): Promise<string> {
  assertStorage();
  if (useBlob()) {
    const r = await put(pathname, Buffer.from(bytes), { access: "private", contentType, addRandomSuffix: true });
    return r.pathname;
  }
  const p = `${pathname}.${Date.now()}`;
  await mkdir(path.dirname(path.join(LOCAL, p)), { recursive: true });
  await writeFile(path.join(LOCAL, p), bytes);
  return p;
}

export async function readFileBytes(pathname: string): Promise<Uint8Array | null> {
  assertStorage();
  if (useBlob()) {
    const r = await get(pathname, { access: "private" });
    if (!r || r.statusCode !== 200) return null;
    return new Uint8Array(await new Response(r.stream).arrayBuffer());
  }
  const full = path.join(LOCAL, pathname);
  if (!full.startsWith(LOCAL)) return null;
  return readFile(full).then((b) => new Uint8Array(b)).catch(() => null);
}

export async function deleteFile(pathname: string): Promise<void> {
  try {
    if (useBlob()) await del(pathname);
    else if (path.join(LOCAL, pathname).startsWith(LOCAL)) await rm(path.join(LOCAL, pathname), { force: true });
  } catch (e) {
    console.error("deleteFile failed", pathname, e); // a leftover old file is harmless; the new one is already saved
  }
}
