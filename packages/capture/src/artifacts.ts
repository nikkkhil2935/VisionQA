import { createHash, randomUUID } from "node:crypto";
import { lstat, open, link, unlink } from "node:fs/promises";
import { resolve } from "node:path";
export const maxImageBytes = 5_000_000;
export function tileOffsets(documentHeight: number, viewportHeight: number) {
  if (
    !Number.isFinite(documentHeight) ||
    !Number.isFinite(viewportHeight) ||
    documentHeight < 1 ||
    viewportHeight < 1
  )
    throw new Error("Invalid capture dimensions");
  const bottom = Math.max(0, Math.ceil(documentHeight - viewportHeight)),
    stride = Math.max(1, Math.floor(viewportHeight * 0.9));
  const offsets = [0];
  while (offsets.length < 6 && offsets.at(-1)! < bottom)
    offsets.push(Math.min(bottom, offsets.at(-1)! + stride));
  return { offsets, truncated: offsets.at(-1)! < bottom };
}
export function redactUrl(input: string) {
  try {
    const url = new URL(input);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return "[redacted]";
    url.hash = "";
    for (const key of new Set(url.searchParams.keys()))
      url.searchParams.set(key, "REDACTED");
    return url.href;
  } catch {
    return "[redacted]";
  }
}
export async function artifact(root: string, name: string, bytes: Buffer) {
  if (
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}$/.test(name) ||
    name === ".." ||
    name === "."
  )
    throw new Error("Unsafe artifact path");
  const dir = await lstat(root);
  if (!dir.isDirectory() || dir.isSymbolicLink())
    throw new Error("Unsafe artifact directory");
  const path = resolve(root, name),
    tmp = resolve(root, ".tmp-" + randomUUID());
  const handle = await open(tmp, "wx", 0o600);
  try {
    await handle.writeFile(bytes);
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await link(tmp, path);
  } finally {
    await unlink(tmp);
  }
  return {
    path: name,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}
