/**
 * Whether a file is there, telling one that is missing from one that cannot
 * be read, and moving and deleting folders in a way that works on Windows.
 */
import fs from "node:fs/promises";
import type { Shell } from "./views.ts";

/** The shell that the commands nntp2 shows are for on this computer. */
export const SHELL: Shell = process.platform === "win32" ? "powershell" : "sh";

export async function exists(file: string): Promise<boolean> {
  try {
    await fs.lstat(file);
    return true;
  } catch (e) {
    if (isMissing(e)) return false;
    throw e;
  }
}

export function isMissing(e: unknown): boolean {
  return e instanceof Error && "code" in e && e.code === "ENOENT";
}

/** What Windows says while another program, such as a virus scanner, has a file in a folder open. */
function isBusy(e: unknown): boolean {
  return e instanceof Error && "code" in e && ["EPERM", "EBUSY", "EACCES"].includes(String(e.code));
}

/** How long `moveDirectory` keeps trying, in milliseconds. */
const MOVE_FOR = 1000;

/**
 * Renames the folder `from` to `to`. Windows refuses while another program
 * has a file in it open, which a virus scanner often does for a moment after
 * git writes, so it tries again for up to a second.
 */
export async function moveDirectory(from: string, to: string): Promise<void> {
  const until = Date.now() + MOVE_FOR;
  for (;;) {
    try {
      await fs.rename(from, to);
      return;
    } catch (e) {
      if (!isBusy(e) || Date.now() >= until) throw e;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
}

/** Deletes the folder or file `dir`, with everything in it, trying again as Windows needs. Nothing there is not an error. */
export async function removeDirectory(dir: string): Promise<void> {
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
}

/**
 * Whether Windows can make a folder called `name`. It cannot make one with
 * the name of a device, with or without an extension and in any case, or one
 * whose name ends in a dot. Windows names `com0`, `lpt0` and those ending in
 * a superscript digit as devices too, and git for Windows refuses `lpt0`.
 */
export function windowsCanName(name: string): boolean {
  return (
    !/^(con|prn|aux|nul|com[0-9\u00B9\u00B2\u00B3]|lpt[0-9\u00B9\u00B2\u00B3])(\..*)?$/i.test(name) &&
    !name.endsWith(".")
  );
}
