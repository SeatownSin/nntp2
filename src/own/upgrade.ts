/**
 * Signing the user's own files again in the newest format.
 * Takes every path as an argument. See `src/config.ts` for where they are.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { newContentId, readItem } from "../item.ts";
import type { Bytes, Identity } from "../keys.ts";
import { encryptHeader, readProfile } from "../profile.ts";
import { isSealed, openContent } from "../private.ts";
import { formatRef } from "../ref.ts";
import { encryptionOf } from "../seal.ts";
import { changesSince, FORMAT, InvalidFile, now, readSigned, writeSigned } from "../signed.ts";
import { signedPaths } from "../tree.ts";
import type { Upgraded } from "../views.ts";
import { keepOwnBytes } from "./bytes.ts";

/** An upgrade that was stopped before it changed anything. The message names the file. */
export class UpgradeError extends Error {}

/**
 * Signs again, in the newest format, each of the user's own files that is in
 * an older one. An item keeps its path, `id`, `version` and `created`, so
 * what refers to it still does. This is the one place that writes over an
 * item file. Every file is made and read back before any is written, and a
 * file that is not signed by the user is left alone. A private item is sealed
 * again for the same readers, and one that does not open is left alone. Publishes nothing. If it is
 * stopped part way, running it again does the rest.
 */
export async function upgradeOwn(meDir: string, identity: Identity): Promise<Upgraded["upgraded"]> {
  const { publicKey } = identity;
  await keepOwnBytes(meDir, publicKey);
  const encryption = await encryptionOf(identity);
  const made: { path: string; raw: Bytes }[] = [];
  let oldest = FORMAT;
  for (const { path: file, key } of await signedPaths(meDir, publicKey)) {
    const bytes = new Uint8Array(await fs.readFile(path.join(meDir, file)));
    try {
      const before = await readSigned(bytes, publicKey).catch((e: unknown) => {
        // Not signed, or not by this user, or newer than this code: `publishState` lists it.
        if (e instanceof InvalidFile) return undefined;
        throw e;
      });
      if (before === undefined || before.format === FORMAT) continue;
      const { headers, body } = before;
      let raw: Bytes;
      if (key === undefined) {
        // A reader prefers the newest profile it has seen, so this one needs a time of its own.
        const updated = headers.map((h) => (h.key === "updated" ? { ...h, value: now() } : h));
        const rest = updated.filter((h) => h.key !== "encrypt");
        raw = await writeSigned(identity, [...rest, encryptHeader(encryption.encryptKey)], body);
        await readProfile(raw, publicKey);
      } else if (isSealed(await readItem(bytes, key))) {
        const opened = await openContent(bytes, before, formatRef(key), encryption);
        if (opened === undefined) continue;
        raw = await writeSigned(identity, headers, await opened.again());
        const { to } = await readItem(raw, key, encryption);
        if (String(to) !== String(opened.to)) throw new Error("it would not name the same readers");
      } else {
        raw = await writeSigned(identity, headers, body);
        await readItem(raw, key);
      }
      oldest = Math.min(oldest, before.format);
      made.push({ path: file, raw });
    } catch (e) {
      throw new UpgradeError(`nothing was upgraded. ${file}: ${e instanceof Error ? e.message : String(e)}`, {
        cause: e,
      });
    }
  }
  for (const { path: file, raw } of made) {
    // Renamed into place, so that no file is ever half written. A publish never stages what is beside the tree.
    const beside = path.join(meDir, `.upgrade-${newContentId()}`);
    try {
      await fs.writeFile(beside, raw, { flag: "wx" });
      await fs.rename(beside, path.join(meDir, file));
    } finally {
      await fs.rm(beside, { force: true });
    }
  }
  return { files: made.length, changes: changesSince(oldest) };
}
