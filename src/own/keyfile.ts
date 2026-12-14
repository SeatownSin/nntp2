/**
 * The user's key file: making it, reading it, and keeping it out of git.
 * Takes every path as an argument. See `src/config.ts` for where they are.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { exists, isMissing } from "../files.ts";
import { isIgnored, isRepository, isTracked } from "../git.ts";
import { type Identity, loadIdentity, newIdentity } from "../keys.ts";

/** Whether `file` is `dir` or somewhere under it. */
export function inside(dir: string, file: string): boolean {
  const rel = path.relative(dir, file);
  return rel !== "" && rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
}

/**
 * Throws unless git ignores the key file and does not track it. A key file
 * outside the content repository is safe from it. Call this before any
 * commit or push of the content repository.
 */
export function checkKeyIgnored(meDir: string, keyFile: string): void {
  if (!inside(meDir, keyFile)) return;
  const rel = path.relative(meDir, keyFile);
  if (!isIgnored(meDir, rel)) {
    throw new Error(`git does not ignore ${keyFile}. Add it to ${path.join(meDir, ".gitignore")}.`);
  }
  if (isTracked(meDir, rel)) {
    throw new Error(`git tracks ${keyFile}. Remove it from the repository with "git rm --cached".`);
  }
}

/**
 * Adds the key file to the content repository's `.gitignore`, unless git
 * already ignores it. Does nothing when the key file is outside the content
 * repository. Does not commit the change.
 */
export async function ignoreKeyFile(meDir: string, keyFile: string): Promise<void> {
  if (!inside(meDir, keyFile)) return;
  const rel = path.relative(meDir, keyFile);
  if (isIgnored(meDir, rel)) return;
  const pattern = "/" + rel.split(path.sep).join("/");
  const ignore = path.join(meDir, ".gitignore");
  const before = (await exists(ignore)) ? await fs.readFile(ignore, "utf8") : "";
  const gap = before === "" || before.endsWith("\n") ? "" : "\n";
  await fs.writeFile(ignore, `${before}${gap}# Your private key. Never commit it.\n${pattern}\n`);
}

/**
 * Creates a new identity and writes its key file, readable by its owner
 * only. Never overwrites a key file. If the key file is inside the content
 * repository, makes git ignore it first.
 */
export async function createKeyFile(meDir: string, keyFile: string): Promise<Identity> {
  if (await exists(keyFile)) throw new Error(`${keyFile} already exists. Not overwriting it.`);
  if (inside(meDir, keyFile)) {
    if (!isRepository(meDir)) {
      throw new Error(`${meDir} is not a git repository. Clone your content repository there first.`);
    }
    await ignoreKeyFile(meDir, keyFile);
    checkKeyIgnored(meDir, keyFile);
  }
  const identity = await newIdentity();
  await fs.mkdir(path.dirname(keyFile), { recursive: true });
  // "wx" fails if the file appeared since the check above.
  await fs.writeFile(keyFile, identity.secret + "\n", { flag: "wx", mode: 0o600 });
  return identity;
}

/** Loads the identity in a key file. */
export async function loadKeyFile(keyFile: string): Promise<Identity> {
  let text: string;
  try {
    text = await fs.readFile(keyFile, "utf8");
  } catch (e) {
    if (isMissing(e)) throw new Error(`no key file at ${keyFile}. Run "nntp2 identity create" first.`);
    throw e;
  }
  return loadIdentity(text.trim());
}
