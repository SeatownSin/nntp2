/**
 * The user's key file: making it, reading it, and keeping it out of git.
 * Takes every path as an argument. See `src/config.ts` for where they are.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { exists, isMissing } from "../files.ts";
import {
  blobNames,
  type Committed,
  isIgnored,
  isRepository,
  isTracked,
  publishedBase,
  publishedFiles,
  unpushedFiles,
} from "../git.ts";
import { type Identity, loadIdentity, newIdentity } from "../keys.ts";
import { changing } from "./lock.ts";
import { replaceFile } from "./write.ts";

/** Whether `file` is `dir` or somewhere under it. */
export function inside(dir: string, file: string): boolean {
  const rel = path.relative(dir, file);
  return rel !== "" && rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
}

/** `text` as one word of a shell command. */
const quoted = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

const notIgnored = (meDir: string, keyFile: string) =>
  `git does not ignore ${keyFile}. Add it to ${path.join(meDir, ".gitignore")}.`;

const tracked = (meDir: string, rel: string) =>
  "Git tracks your key file. This command makes it stop, and keeps the file: " +
  `cd ${quoted(meDir)} && git rm --cached ${quoted(rel)}`;

/**
 * Throws unless git ignores the key file and does not track it. A key file
 * outside the content repository is safe from it. This says nothing about
 * commits that are there already: before a push, use `keyState`.
 */
export function checkKeyIgnored(meDir: string, keyFile: string): void {
  if (!inside(meDir, keyFile)) return;
  const rel = path.relative(meDir, keyFile);
  if (!isIgnored(meDir, rel)) {
    throw new Error(notIgnored(meDir, keyFile));
  }
  if (isTracked(meDir, rel)) {
    throw new Error(tracked(meDir, rel));
  }
}

/** Tells whether a file in a commit is the key, under any name and with any line ending. */
async function keyFinder(keyFile: string): Promise<(file: Committed) => boolean> {
  const raw = await fs.readFile(keyFile, "latin1");
  const secret = raw.trim();
  const contents = new Set([raw, secret, `${secret}\n`, `${secret}\r\n`]);
  const names = new Set([...contents].flatMap((c) => blobNames(Buffer.from(c, "latin1"))));
  return (file) => !file.removed && names.has(file.blob);
}

/**
 * What is wrong when a commit of `tip` that is not published holds the key,
 * even if a later one removed it: a push sends them all. An older key counts
 * too, when it was at the key file's path. Does not find a secret inside a
 * longer file. Throws when git fails.
 */
export async function keyInUnpushed(meDir: string, keyFile: string, tip = "HEAD"): Promise<string | undefined> {
  const isKey = await keyFinder(keyFile);
  const at = inside(meDir, keyFile) ? path.relative(meDir, keyFile).split(path.sep).join("/") : undefined;
  const held = unpushedFiles(meDir, tip).some((files) => files.some((f) => isKey(f) || (!f.removed && f.path === at)));
  if (!held) return undefined;
  const base = publishedBase(meDir);
  // `read-tree` and not `rm --cached`, which refuses when a file has changed since the commit.
  const undo = base === undefined ? "git update-ref -d HEAD && git read-tree --empty" : `git reset ${base}`;
  return (
    "A commit that is not published yet holds your private key. This command undoes the commits that are not " +
    `published, and your files stay as they are: cd ${quoted(meDir)} && ${undo}`
  );
}

/**
 * Whether the key is safe from a publish: what must stop one, and what the
 * user must know. A key that is published already does not stop one, because
 * that would protect nothing. Throws when git fails.
 */
export async function keyState(meDir: string, keyFile: string): Promise<{ problems: string[]; warnings: string[] }> {
  const problems: string[] = [];
  const rel = inside(meDir, keyFile) ? path.relative(meDir, keyFile) : undefined;
  if (rel !== undefined && !isIgnored(meDir, rel)) problems.push(notIgnored(meDir, keyFile));
  // Only this key, and not an older one at its path: the user may have replaced that one for this reason.
  const published = publishedFiles(meDir)
    .flat()
    .some(await keyFinder(keyFile));
  const held = await keyInUnpushed(meDir, keyFile);
  if (held !== undefined) problems.push(held);
  else if (rel !== undefined && !published && isTracked(meDir, rel)) problems.push(tracked(meDir, rel));
  const warnings = published
    ? [
        "Your private key has been published. Anyone can have a copy and sign as you, and removing it from the " +
          "repository does not change that. Make a new identity, and tell the people who follow you.",
      ]
    : [];
  return { problems, warnings };
}

/**
 * Adds the key file to the content repository's `.gitignore`, unless git
 * already ignores it. Does nothing when the key file is outside the content
 * repository. Does not commit the change.
 */
export async function ignoreKeyFile(meDir: string, keyFile: string): Promise<void> {
  if (!inside(meDir, keyFile)) return;
  await changing(meDir, async () => {
    const rel = path.relative(meDir, keyFile);
    if (isIgnored(meDir, rel)) return;
    const pattern = "/" + rel.split(path.sep).join("/");
    const ignore = path.join(meDir, ".gitignore");
    const before = (await exists(ignore)) ? await fs.readFile(ignore, "utf8") : "";
    const gap = before === "" || before.endsWith("\n") ? "" : "\n";
    await replaceFile(meDir, ignore, `${before}${gap}# Your private key. Never commit it.\n${pattern}\n`);
  });
}

/**
 * Creates a new identity and writes its key file, readable by its owner
 * only. Never overwrites a key file. If the key file is inside the content
 * repository, makes git ignore it first.
 */
export async function createKeyFile(meDir: string, keyFile: string): Promise<Identity> {
  return changing(meDir, async () => {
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
  });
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
