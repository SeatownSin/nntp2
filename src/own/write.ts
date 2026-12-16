/**
 * Putting a file in the content repository whole, or not at all.
 * Takes every path as an argument. See `src/config.ts` for where they are.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Writes `bytes` to `file`, which is somewhere in `meDir`, in place of what is
 * there. Someone who reads it meanwhile gets the old file or the new one. If
 * anything fails, the old one is as it was.
 */
export async function replaceFile(meDir: string, file: string, bytes: Uint8Array | string): Promise<void> {
  // Beside the tree, because a rename works only within one disk. A publish never stages what is there.
  const beside = path.join(meDir, `.saving-${randomUUID()}`);
  try {
    // On the disk before the rename, or a computer that stops could keep the name and not the bytes.
    await fs.writeFile(beside, bytes, { flag: "wx", flush: true });
    await fs.rename(beside, file);
  } finally {
    await fs.rm(beside, { force: true });
  }
}
