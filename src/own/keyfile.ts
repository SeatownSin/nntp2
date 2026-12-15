/**
 * The user's key file: making it, reading it, and keeping it out of git.
 * Takes every path as an argument. See `src/config.ts` for where they are.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { exists, isMissing, removeDirectory } from "../files.ts";
import { isIgnored, isRepository, isTracked } from "../git.ts";
import { type Identity, loadIdentity, newIdentity } from "../keys.ts";

/** Whether `file` is `dir` or somewhere under it. */
export function inside(dir: string, file: string): boolean {
  const rel = path.relative(dir, file);
  return rel !== "" && rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
}

/** `file` relative to `dir`, as git takes a path: with "/" on every system. */
function forGit(dir: string, file: string): string {
  return path.relative(dir, file).split(path.sep).join("/");
}

/**
 * Throws unless git ignores the key file and does not track it. A key file
 * outside the content repository is safe from it. Call this before any
 * commit or push of the content repository.
 */
export function checkKeyIgnored(meDir: string, keyFile: string): void {
  if (!inside(meDir, keyFile)) return;
  const rel = forGit(meDir, keyFile);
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
  const rel = forGit(meDir, keyFile);
  if (isIgnored(meDir, rel)) return;
  const pattern = "/" + rel;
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
  const already = new Error(`${keyFile} already exists. Not overwriting it.`);
  if (await exists(keyFile)) throw already;
  if (inside(meDir, keyFile)) {
    if (!isRepository(meDir)) {
      throw new Error(`${meDir} is not a git repository. Clone your content repository there first.`);
    }
    await ignoreKeyFile(meDir, keyFile);
    checkKeyIgnored(meDir, keyFile);
  }
  const identity = await newIdentity();
  await fs.mkdir(path.dirname(keyFile), { recursive: true });
  if (process.platform !== "win32") {
    // "wx" fails if the file appeared since the check above.
    await fs.writeFile(keyFile, identity.secret + "\n", { flag: "wx", mode: 0o600 });
    return identity;
  }
  await emptyPrivateFileOnWindows(keyFile, already);
  // "r+" writes into the file that was made, and fails if it is gone.
  await fs.writeFile(keyFile, identity.secret + "\n", { flag: "r+" });
  return identity;
}

/**
 * Makes `file` on Windows, empty, and for the user alone from the moment it
 * exists. Windows ignores the mode: a new file takes the permissions of its
 * folder, which can let every account on the computer read it. Windows
 * checks them when a file is opened, so another account that opened the file
 * before it was made private would keep reading it. So the file is made in a
 * new folder that is the user's alone, and so is the file at once, then given
 * a list of its own and linked into place. The secret is written only after
 * that, so a folder left behind holds no secret. Throws `already` if `file`
 * appeared in the meantime.
 */
async function emptyPrivateFileOnWindows(file: string, already: Error): Promise<void> {
  const dir = await fs.mkdtemp(path.join(path.dirname(file), ".nntp2-new-key-"));
  try {
    ownerOnlyOnWindows(dir, "(OI)(CI)F");
    const made = path.join(dir, "key");
    await fs.writeFile(made, "", { flag: "wx" });
    // A list of its own, which no folder it is in passes anything down to.
    ownerOnlyOnWindows(made);
    // A link, unlike a rename, never replaces a file that is there.
    await fs.link(made, file).catch((e: unknown) => {
      throw e instanceof Error && "code" in e && e.code === "EEXIST" ? already : e;
    });
  } finally {
    await removeDirectory(dir);
  }
}

/**
 * Makes `file`, or a folder, readable and writable by the user alone, on
 * Windows: it stops taking permissions from its folder, and gives `rights`
 * to the user's SID and to no one else. For a folder, `(OI)(CI)F` passes
 * them down to what is made in it. A SID is the same in every language, and
 * needs no quoting.
 */
export function ownerOnlyOnWindows(file: string, rights = "F"): void {
  // By their full paths: Git's own `whoami` is often first on the path, and takes other options.
  const system = path.join(process.env["SystemRoot"] ?? "C:\\Windows", "System32");
  const who = spawnSync(path.join(system, "whoami.exe"), ["/user", "/fo", "csv", "/nh"], { encoding: "utf8" });
  const sid = /"(S-[0-9-]+)"\s*$/.exec(who.stdout ?? "")?.[1];
  if (sid === undefined) {
    throw new Error(`could not find who you are on this computer: ${(who.stderr ?? "").trim() || who.error?.message}`);
  }
  const set = spawnSync(path.join(system, "icacls.exe"), [file, "/inheritance:r", "/grant:r", `*${sid}:${rights}`], {
    encoding: "utf8",
  });
  if (set.status !== 0) {
    const said = `${set.stdout ?? ""}${set.stderr ?? ""}`.trim() || set.error?.message;
    throw new Error(`could not make ${file} readable by you alone, so no key was written: ${said}`);
  }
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
  if (text.trim() === "") {
    throw new Error(
      `${keyFile} is empty: making the key stopped before the key was written. Delete it, then run "nntp2 identity create" again.`,
    );
  }
  return loadIdentity(text.trim());
}
