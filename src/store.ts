/**
 * A user's own content repository on disk: cloning it, the key file, the
 * profile, and publishing.
 * Takes every path as an argument. See `src/config.ts` for where they are.
 */
import fs from "node:fs/promises";
import path from "node:path";
import {
  changes,
  checkoutBranch,
  clone,
  commit,
  committedBytes,
  committedTopLevel,
  currentBranch,
  hasCommits,
  isIgnored,
  isRepository,
  isTracked,
  keepBytes,
  push,
  remoteUrl,
  restore,
  unpushed,
} from "./git.ts";
import { cleanImage, filesIn, ImageError, imageMarkdown, MAX_IMAGES, sizeText } from "./image.ts";
import {
  isEmoji,
  isReaction,
  type Item,
  type ItemKey,
  newContentId,
  type NewItem,
  REACTION_TYPE,
  reactionEmoji,
  readItem,
  writeItem,
} from "./item.ts";
import { type Bytes, type Identity, loadIdentity, newIdentity, PUBLIC_KEY } from "./keys.ts";
import { type Connection, HANDLE, type NewProfile, type Profile, readProfile, writeProfile } from "./profile.ts";
import { ID, type Ref } from "./ref.ts";
import { changesSince, FORMAT, InvalidFile, NewerFormat, now, readSigned, writeSigned } from "./signed.ts";
import { readTree, signedPaths, verifyBytes } from "./tree.ts";
import type { Change, PublishState, Status, Upgraded } from "./views.ts";

export type { PublishState, Stage, Status } from "./views.ts";

/** Where a user's profile is, inside their content repository. */
export function profilePath(repo: string, publicKey: string): string {
  return path.join(repo, publicKey, "profile.txt");
}

/** Whether `file` is `dir` or somewhere under it. */
function inside(dir: string, file: string): boolean {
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
 * Makes git keep the exact bytes of every file in the user's content
 * repository, and undoes what it did to the user's own signed files before:
 * one that fails verification, and verifies as committed, is restored. No
 * other file is touched, because it may be work that is not published. Nor is
 * one in a newer format, which an upgrade wrote: the committed one is older. Call
 * this before reading or writing the tree in anything that changes it.
 */
export async function keepOwnBytes(meDir: string, publicKey: string): Promise<void> {
  // Without its own repository, git would find the one that holds `meDir`.
  if (!isRepository(meDir) || !(await keepBytes(meDir))) return;
  const verifies = async (file: string, read: () => Bytes | Promise<Bytes>) => {
    try {
      await verifyBytes(publicKey, file, await read());
      return true;
    } catch (e) {
      // Its signature is good, so git did not change it.
      return e instanceof NewerFormat;
    }
  };
  for (const { path: file, kind } of changes(meDir, [publicKey])) {
    if (kind !== "changed") continue;
    const onDisk = path.join(meDir, file);
    // A link was put there by a person, and is not git's doing.
    if (!(await fs.lstat(onDisk)).isFile()) continue;
    if (await verifies(file, async () => new Uint8Array(await fs.readFile(onDisk)))) continue;
    if (await verifies(file, () => committedBytes(meDir, file))) await restore(meDir, file);
  }
}

/**
 * Does `keepOwnBytes` for whoever owns the key file. Does nothing before
 * there is a key: the files could not be repaired yet, and `keepOwnBytes`
 * looks at them only the first time.
 */
export async function keepBytesOf(meDir: string, keyFile: string): Promise<void> {
  if (!isRepository(meDir) || !(await exists(keyFile))) return;
  await keepOwnBytes(meDir, (await loadKeyFile(keyFile)).publicKey);
}

/**
 * Clones the user's content repository from `url` into `meDir`, then makes
 * git ignore the key file. Running it again with the same URL only does the
 * second part. Refuses when `meDir` holds anything else, and never deletes
 * or overwrites it. Refuses a repository that is not a content repository,
 * such as this code repository pasted by mistake. A failed clone leaves
 * nothing behind that it made.
 *
 * With `branch`, a new clone is put on that branch, made from the default
 * branch if `url` does not have it. Refuses a repository with nothing
 * published: the first branch pushed to an empty GitHub repository becomes
 * its default branch, which everyone reads and GitHub will not delete.
 */
export async function initRepository(meDir: string, keyFile: string, url: string, branch?: string): Promise<Status> {
  const made = await claimDir(meDir, url);
  if (made === "cloned already") {
    checkContentRepository(meDir, url);
  } else {
    try {
      await clone(url, meDir);
      if (branch !== undefined) {
        if (!hasCommits(meDir)) {
          throw new Error(`${url} has nothing published yet. Publish it without a branch first, then start ${branch}.`);
        }
        await checkoutBranch(meDir, branch);
      }
      checkContentRepository(meDir, url);
    } catch (e) {
      if (made === "created") await fs.rm(meDir, { recursive: true, force: true });
      else await emptyDir(meDir);
      throw e;
    }
  }
  await keepBytesOf(meDir, keyFile);
  await ignoreKeyFile(meDir, keyFile);
  return ownStatus(meDir, keyFile);
}

/**
 * Throws unless what is committed in the clone at `meDir` could be a content
 * repository: nothing yet, or at most one `<public key>/` directory and a
 * `.gitignore`. See "Content repositories" in docs/format.md.
 */
function checkContentRepository(meDir: string, url: string): void {
  const names = committedTopLevel(meDir);
  const others = names.filter((n) => n !== ".gitignore" && !PUBLIC_KEY.test(n));
  const trees = names.filter((n) => PUBLIC_KEY.test(n));
  if (others.length === 0 && trees.length <= 1) return;
  const what =
    others.length > 0
      ? `it holds ${others.slice(0, 5).join(", ")}${others.length > 5 ? ", …" : ""}`
      : `it holds ${trees.length} users' trees`;
  throw new Error(
    `${url} is not a content repository: ${what}. Give the URL of your own <handle>-nntp2 repository, ` +
      "created empty on GitHub with no README, license or .gitignore.",
  );
}

/**
 * Checks that `meDir` can take a clone of `url`. Says whether it is missing
 * ("created", as the clone will make it), an empty directory ("empty"), or
 * already a clone of `url`. Throws for anything else.
 */
export async function claimDir(meDir: string, url: string): Promise<"created" | "empty" | "cloned already"> {
  let stat;
  try {
    stat = await fs.lstat(meDir);
  } catch (e) {
    if (isMissing(e)) return "created";
    throw e;
  }
  if (!stat.isDirectory()) throw new Error(`${meDir} is a file, not a directory. Move it out of the way first.`);
  if (isRepository(meDir)) {
    const origin = remoteUrl(meDir);
    if (origin === url) return "cloned already";
    const has = origin === undefined ? "with no origin" : `whose origin is ${origin}`;
    throw new Error(`${meDir} is already a git repository ${has}. Not touching it.`);
  }
  const entries = await fs.readdir(meDir);
  if (entries.length > 0) {
    throw new Error(
      `${meDir} is not empty and is not a git repository. It holds: ${entries.slice(0, 5).join(", ")}${entries.length > 5 ? ", …" : ""}. Not touching it.`,
    );
  }
  return "empty";
}

/** Removes everything inside `dir`, which `claimDir` found empty. */
async function emptyDir(dir: string): Promise<void> {
  for (const entry of await fs.readdir(dir)) await fs.rm(path.join(dir, entry), { recursive: true, force: true });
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

/**
 * Reads and verifies a user's own profile. Returns undefined if there is none.
 * Throws `NewerFormat` if the user upgraded it with a newer nntp2.
 */
export async function readOwnProfile(meDir: string, publicKey: string): Promise<Profile | undefined> {
  let raw: Uint8Array<ArrayBuffer>;
  try {
    raw = new Uint8Array(await fs.readFile(profilePath(meDir, publicKey)));
  } catch (e) {
    if (isMissing(e)) return undefined;
    throw e;
  }
  try {
    return await readProfile(raw, publicKey);
  } catch (e) {
    if (!(e instanceof NewerFormat)) throw e;
    throw new NewerFormat(
      "your profile was written by a newer version of nntp2 than this one. Update nntp2, then try again.",
    );
  }
}

/** Signs a profile and writes it into the content repository. Returns its path. */
export async function writeOwnProfile(meDir: string, identity: Identity, profile: NewProfile): Promise<string> {
  await keepOwnBytes(meDir, identity.publicKey);
  const file = profilePath(meDir, identity.publicKey);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, await writeProfile(identity, profile));
  return file;
}

/**
 * Works out who the user is, and the first setup step not done yet. Throws
 * if the key file or the profile is there but cannot be used: that needs a
 * person to look at it, not a fresh start.
 */
export async function ownStatus(meDir: string, keyFile: string): Promise<Status> {
  if (!(await exists(meDir)) || !isRepository(meDir)) return { stage: "no-repo", meDir, keyFile };
  const location = remoteUrl(meDir);
  const base = { meDir, keyFile, ...(location === undefined ? {} : { location }) };
  if (!(await exists(keyFile))) return { stage: "no-key", ...base };
  const { publicKey } = await loadKeyFile(keyFile);
  const profile = await readOwnProfile(meDir, publicKey);
  if (profile === undefined) return { stage: "no-profile", ...base, publicKey };
  const otherProfiles = await otherCommittedProfiles(meDir, publicKey);
  return { stage: "ready", ...base, publicKey, profile, ...(otherProfiles.length === 0 ? {} : { otherProfiles }) };
}

/**
 * The public keys other than `publicKey` with a valid profile committed at
 * `HEAD`, in this format or a newer one. `connect` refuses a repository that has any. It reads what is
 * committed, not the disk: a publish leaves other users' trees alone, so one
 * deleted only from the disk is still there for everyone else.
 */
async function otherCommittedProfiles(meDir: string, publicKey: string): Promise<string[]> {
  const found: string[] = [];
  for (const name of committedTopLevel(meDir)) {
    if (name === publicKey || !PUBLIC_KEY.test(name)) continue;
    try {
      await readProfile(committedBytes(meDir, `${name}/profile.txt`), name);
      found.push(name);
    } catch (e) {
      // Missing or invalid: `connect` ignores it too.
      if (e instanceof NewerFormat) found.push(name);
    }
  }
  return found;
}

export interface ProfileChange {
  readonly handle?: string;
  readonly bio?: string;
}

/**
 * Changes the handle or the bio, keeping everything else in the profile, and
 * signs it with a new `updated` time. Creates the profile if there is none.
 */
export async function updateOwnProfile(meDir: string, identity: Identity, change: ProfileChange): Promise<string> {
  if (change.handle !== undefined && !HANDLE.test(change.handle)) {
    throw new Error("a handle is 1 to 64 letters, digits, '.', '_' or '-', and does not start with a dot");
  }
  await keepOwnBytes(meDir, identity.publicKey);
  const current = await readOwnProfile(meDir, identity.publicKey);
  const handle = change.handle ?? current?.handle;
  return writeOwnProfile(meDir, identity, {
    ...(handle === undefined ? {} : { handle }),
    connections: current?.connections ?? [],
    bio: change.bio ?? current?.bio ?? "",
    others: current?.others ?? [],
  });
}

/**
 * Adds a `connection` line to the user's profile, keeping everything else in
 * it, and signs it with a new `updated` time. Throws if there is no profile,
 * or if the profile already has a connection to that public key.
 */
export async function addOwnConnection(meDir: string, identity: Identity, connection: Connection): Promise<Profile> {
  await keepOwnBytes(meDir, identity.publicKey);
  const current = await readOwnProfile(meDir, identity.publicKey);
  if (current === undefined) throw new Error(`you have no profile yet. Run "nntp2 identity set --handle <h>" first.`);
  if (current.connections.some((c) => c.publicKey === connection.publicKey)) {
    throw new Error(`you already have a connection to ${connection.publicKey}`);
  }
  await writeOwnProfile(meDir, identity, {
    ...(current.handle === undefined ? {} : { handle: current.handle }),
    connections: [...current.connections, connection],
    bio: current.bio,
    others: current.others,
  });
  return (await readOwnProfile(meDir, identity.publicKey))!;
}

/**
 * Takes the `connection` line for `publicKey` out of the user's profile,
 * keeping everything else in it, and signs it with a new `updated` time.
 * Throws if there is no profile or no such line. Returns the new profile.
 */
export async function removeOwnConnection(meDir: string, identity: Identity, publicKey: string): Promise<Profile> {
  await keepOwnBytes(meDir, identity.publicKey);
  const current = await readOwnProfile(meDir, identity.publicKey);
  if (current === undefined) throw new Error(`you have no profile yet. Run "nntp2 identity set --handle <h>" first.`);
  if (!current.connections.some((c) => c.publicKey === publicKey)) {
    throw new Error(`you have no connection to ${publicKey}`);
  }
  await writeOwnProfile(meDir, identity, {
    ...(current.handle === undefined ? {} : { handle: current.handle }),
    connections: current.connections.filter((c) => c.publicKey !== publicKey),
    bio: current.bio,
    others: current.others,
  });
  return (await readOwnProfile(meDir, identity.publicKey))!;
}

/**
 * Signs a new item and writes it into the user's tree, at its key with
 * `.txt` added. Never writes over a file that is already there. Throws if
 * the user has no profile, so that readers have a name to show.
 */
export async function writeOwnItem(meDir: string, identity: Identity, item: NewItem): Promise<ItemKey> {
  await keepOwnBytes(meDir, identity.publicKey);
  if ((await readOwnProfile(meDir, identity.publicKey)) === undefined) {
    throw new Error(`you have no profile yet. Run "nntp2 identity set --handle <h>" first.`);
  }
  const { raw, key } = await writeItem(identity, item);
  const file = path.join(meDir, key.author, key.id, `${key.version}.txt`);
  await fs.mkdir(path.dirname(file), { recursive: true });
  // "wx" fails if the file is there: an item is never rewritten.
  await fs.writeFile(file, raw, { flag: "wx" });
  return key;
}

/** An image to put in a post, as the user's file has it. */
export interface NewImage {
  readonly bytes: Uint8Array<ArrayBuffer>;
  /** What the image shows, for someone who cannot see it. */
  readonly alt: string;
}

/**
 * Signs a new post with images after its text, and writes the images just
 * before it. Each image is cleaned first, as `src/image.ts` says, so there is
 * no way to post one with what the camera wrote in it. If anything fails,
 * nothing is left behind that this call wrote. Throws `ImageError` for an
 * image that cannot be used.
 */
export async function writeOwnPost(
  meDir: string,
  identity: Identity,
  post: { readonly title?: string; readonly text: string; readonly images?: readonly NewImage[] },
): Promise<ItemKey> {
  const images = post.images ?? [];
  if (images.length > MAX_IMAGES) throw new ImageError(`a post can have at most ${MAX_IMAGES} images`);
  const cleaned = new Map<string, Uint8Array>();
  const shown: string[] = [];
  for (const [i, image] of images.entries()) {
    try {
      const { name, bytes } = await cleanImage(image.bytes);
      cleaned.set(name, bytes);
      shown.push(imageMarkdown(name, image.alt));
    } catch (e) {
      if (e instanceof ImageError && images.length > 1) throw new ImageError(`image ${i + 1}: ${e.message}`);
      throw e;
    }
  }
  const body =
    shown.length === 0 ? post.text : [post.text.trimEnd(), ...shown].filter((t) => t !== "").join("\n\n") + "\n";

  await keepOwnBytes(meDir, identity.publicKey);
  const dir = path.join(meDir, identity.publicKey, "files");
  const written: string[] = [];
  try {
    if (cleaned.size > 0) await fs.mkdir(dir, { recursive: true });
    for (const [name, bytes] of cleaned) {
      const file = path.join(dir, name);
      // The name is the hash of the bytes, so a file already there is this image.
      if (!(await exists(file))) written.push(file);
      await fs.writeFile(file, bytes);
    }
    return await writeOwnItem(meDir, identity, {
      ...(post.title === undefined ? {} : { title: post.title }),
      files: [...cleaned.keys()],
      body: new TextEncoder().encode(body),
    });
  } catch (e) {
    for (const file of written) await fs.rm(file, { force: true });
    throw e;
  }
}

/**
 * Runs `remove`, which deletes versions of the user's own content, then
 * deletes the images those versions named and nothing left in the tree does.
 */
async function removingFiles(meDir: string, publicKey: string, remove: () => Promise<void>): Promise<void> {
  const named = async () => new Set((await readTree(meDir, publicKey)).items.flatMap((item) => item.files));
  const before = await named();
  await remove();
  if (before.size === 0) return;
  const after = await named();
  for (const name of before) {
    if (!after.has(name)) await fs.rm(path.join(meDir, publicKey, "files", name), { force: true });
  }
}

/**
 * Deletes one piece of content, every version of it, from the user's own
 * tree, and its images that nothing else there uses. Deletes nothing outside
 * `<meDir>/<public key>/`. Copies other
 * people fetched, and the repository's git history, are not touched.
 * Returns whether there was anything to delete.
 */
export async function removeOwnItem(meDir: string, publicKey: string, id: string): Promise<boolean> {
  if (!ID.test(id)) throw new Error(`bad content id ${JSON.stringify(id)}`);
  await keepOwnBytes(meDir, publicKey);
  const dir = path.join(meDir, publicKey, id);
  if (!(await exists(dir))) return false;
  await removingFiles(meDir, publicKey, () => fs.rm(dir, { recursive: true, force: true }));
  return true;
}

/**
 * Deletes one version of one piece of content from the user's own tree, and
 * the content id's directory when no file is left in it. Images that only
 * this version used go too. Returns whether the
 * version was there.
 */
export async function removeOwnVersion(
  meDir: string,
  publicKey: string,
  id: string,
  version: number,
): Promise<boolean> {
  if (!ID.test(id)) throw new Error(`bad content id ${JSON.stringify(id)}`);
  if (!Number.isSafeInteger(version) || version < 1) throw new Error(`bad version ${version}`);
  await keepOwnBytes(meDir, publicKey);
  const dir = path.join(meDir, publicKey, id);
  const file = path.join(dir, `${version}.txt`);
  if (!(await exists(file))) return false;
  await removingFiles(meDir, publicKey, () => fs.rm(file));
  if ((await fs.readdir(dir)).length === 0) await fs.rmdir(dir);
  return true;
}

export interface ItemChange {
  /** The new title. Omit to keep the title; `null` removes it. */
  readonly title?: string | null;
  readonly body: Uint8Array<ArrayBuffer>;
}

/**
 * Signs the next version of one piece of the user's own content, keeping its
 * `type` and every `ref`, and keeping earlier versions. Throws if the user
 * has no content with that id, or if it is a reaction. An image stays in the
 * new version if the new text still shows it.
 */
export async function editOwnItem(meDir: string, identity: Identity, id: string, change: ItemChange): Promise<ItemKey> {
  if (!ID.test(id)) throw new Error(`bad content id ${JSON.stringify(id)}`);
  await keepOwnBytes(meDir, identity.publicKey);
  const versions = (await readTree(meDir, identity.publicKey)).items.filter((item) => item.key.id === id);
  if (versions.length === 0) throw new Error(`you have no content ${id}`);
  const latest = versions.reduce((a, b) => (b.key.version > a.key.version ? b : a));
  if (isReaction(latest)) throw new Error("a reaction cannot be edited. Remove it and react again.");
  const known = new Set(versions.flatMap((item) => item.files));
  const title = change.title === undefined ? latest.title : (change.title ?? undefined);
  return writeOwnItem(meDir, identity, {
    id,
    version: latest.key.version + 1,
    type: latest.type,
    refs: latest.refs,
    files: filesIn(new TextDecoder().decode(change.body)).filter((name) => known.has(name)),
    ...(title === undefined ? {} : { title }),
    body: change.body,
  });
}

/** What to say after an edit. See "Published is permanent" in the content skill. */
export function edited(version: number): string {
  return `Signed and saved as version ${version}. Earlier versions stay in your repository, and anyone who fetched them may keep them.`;
}

/** The user's reactions with `emoji` to the content `ref` names, whichever version. */
async function ownReactions(meDir: string, publicKey: string, ref: Ref, emoji: string): Promise<Item[]> {
  const { items } = await readTree(meDir, publicKey);
  return items.filter(
    (item) =>
      isReaction(item) &&
      item.refs[0]!.author === ref.author &&
      item.refs[0]!.id === ref.id &&
      reactionEmoji(item) === emoji,
  );
}

/**
 * Adds the user's reaction `emoji` to the content `ref` names. If they already
 * have that emoji on that content, in any version, writes nothing and returns
 * undefined. See "Reactions" in docs/format.md.
 */
export async function react(meDir: string, identity: Identity, ref: Ref, emoji: string): Promise<ItemKey | undefined> {
  if (!isEmoji(emoji)) throw new Error(`${JSON.stringify(emoji)} is not one emoji`);
  await keepOwnBytes(meDir, identity.publicKey);
  if ((await ownReactions(meDir, identity.publicKey, ref, emoji)).length > 0) return undefined;
  return writeOwnItem(meDir, identity, { type: REACTION_TYPE, refs: [ref], body: new TextEncoder().encode(emoji) });
}

/**
 * Removes every one of the user's reactions `emoji` to the content `ref`
 * names, from their own tree. Returns how many it removed. Copies may remain.
 */
export async function unreact(meDir: string, identity: Identity, ref: Ref, emoji: string): Promise<number> {
  if (!isEmoji(emoji)) throw new Error(`${JSON.stringify(emoji)} is not one emoji`);
  await keepOwnBytes(meDir, identity.publicKey);
  const found = await ownReactions(meDir, identity.publicKey, ref, emoji);
  const ids = new Set(found.map((item) => item.key.id));
  for (const id of ids) await removeOwnItem(meDir, identity.publicKey, id);
  return ids.size;
}

/** What to say after a reaction is taken back. See "Published is permanent" in the content skill. */
export const REMOVED = "Removed from your repository. If you had published it, copies may remain.";

/** An upgrade that was stopped before it changed anything. The message names the file. */
export class UpgradeError extends Error {}

/**
 * Signs again, in the newest format, each of the user's own files that is in
 * an older one. An item keeps its path, `id`, `version` and `created`, so
 * what refers to it still does. This is the one place that writes over an
 * item file. Every file is made and read back before any is written, and a
 * file that is not signed by the user is left alone. Publishes nothing. If it is
 * stopped part way, running it again does the rest.
 */
export async function upgradeOwn(meDir: string, identity: Identity): Promise<Upgraded["upgraded"]> {
  const { publicKey } = identity;
  await keepOwnBytes(meDir, publicKey);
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
      oldest = Math.min(oldest, before.format);
      const { headers, body } = before;
      // A reader prefers the newest profile it has seen, so this one needs a time of its own.
      const updated = headers.map((h) => (h.key === "updated" ? { ...h, value: now() } : h));
      const raw = await writeSigned(identity, key === undefined ? updated : headers, body);
      await (key === undefined ? readProfile(raw, publicKey) : readItem(raw, key));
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

/**
 * The paths a publish commits: the user's tree and `.gitignore`. Nothing else
 * in the content repository is ever staged, so a stray file is never
 * published by accident.
 */
function publishPaths(publicKey: string): string[] {
  return [publicKey, ".gitignore"];
}

/**
 * What is saved and not published yet, and what would stop a publish. Reads
 * only from disk: the count of unpushed commits is as of the last push or
 * fetch.
 */
export async function publishState(meDir: string, keyFile: string, branch?: string): Promise<PublishState> {
  const { publicKey } = await loadKeyFile(keyFile);
  const problems: string[] = [];
  try {
    checkKeyIgnored(meDir, keyFile);
  } catch (e) {
    problems.push(e instanceof Error ? e.message : String(e));
  }
  const on = currentBranch(meDir);
  if (branch !== undefined && on !== branch) {
    problems.push(
      `${meDir} is on ${on ?? "no branch"}, but the branch setting is ${branch}. Use a checkout made for that branch.`,
    );
  }
  const tree = await readTree(meDir, publicKey, { checkFiles: true });
  for (const p of tree.problems) problems.push(`${p.path}: ${p.reason}`);
  if (tree.profile === undefined && !tree.problems.some((p) => p.path === `${publicKey}/profile.txt`)) {
    problems.push(`you have no profile yet. Make one with "nntp2 identity set --handle <h>".`);
  }
  const named = new Set(tree.items.flatMap((i) => i.files));
  for (const name of tree.files) {
    if (!named.has(name))
      problems.push(`${publicKey}/files/${name}: no post of yours uses this image. Delete the file.`);
  }
  const warnings: string[] = [];
  if (tree.size > LARGE_TREE) {
    warnings.push(
      `Everything you publish comes to ${sizeText(tree.size)}. Everyone who reads you copies all of it, ` +
        "and GitHub asks for repositories under about 1 GB.",
    );
  }
  const formats = [...(tree.profile === undefined ? [] : [tree.profile]), ...tree.items].map((file) => file.format);
  const items = new Map(tree.items.map((i) => [`${i.key.author}/${i.key.id}/${i.key.version}.txt`, i]));
  return {
    changes: changes(meDir, publishPaths(publicKey)).map((c): Change => ({ ...c, what: describe(c.path, items) })),
    unpushed: unpushed(meDir),
    problems,
    warnings,
    older: formats.filter((format) => format < FORMAT).length,
    upgrades: changesSince(Math.min(FORMAT, ...formats)),
  };
}

/** The size in bytes above which a publish warns. */
const LARGE_TREE = 500_000_000;

/** What a file in the user's content repository is, in a few words. */
function describe(file: string, items: ReadonlyMap<string, Item>): string {
  if (file === ".gitignore") return "keeps your private key out of git";
  if (file.endsWith("/profile.txt")) return "your profile";
  if (file.split("/")[1] === "files") return "an image";
  const item = items.get(file);
  // Removed, or it fails verification and is listed as a problem.
  if (item === undefined) return "a post, reply or reaction";
  if (isReaction(item)) return `your reaction ${reactionEmoji(item)}`;
  const text = (item.title ?? new TextDecoder().decode(item.body))
    .replace(/!\[(.*?)\]\(files\/[^)]*\)/g, (_, alt: string) => `[image: ${alt || "no description"}]`)
    .trim()
    .replace(/\s+/g, " ");
  const start = [...text];
  const what = `your ${item.refs.length > 0 ? "reply" : "post"} "${start.length > 60 ? start.slice(0, 60).join("") + "…" : text}"`;
  return item.key.version > 1 ? `an edit of ${what}` : what;
}

/** A publish that was refused or failed part way. The message says what to do. */
export class PublishError extends Error {}

export interface Published {
  /** The paths committed by this publish. Empty when there was nothing new. */
  readonly committed: readonly string[];
  /** Whether this publish pushed. */
  readonly pushed: boolean;
  readonly state: PublishState;
}

/**
 * Verifies the user's tree, commits it and `.gitignore` as the user's handle
 * and public key, and pushes. Commits nothing if any file has a problem. A
 * failed push leaves the commit, and the next publish pushes it. Never
 * pulls, merges or forces.
 */
export async function publish(meDir: string, keyFile: string, branch?: string): Promise<Published> {
  await keepBytesOf(meDir, keyFile);
  const before = await publishState(meDir, keyFile, branch);
  if (before.problems.length > 0) {
    throw new PublishError(`nothing was published:\n  ${before.problems.join("\n  ")}`);
  }
  const { publicKey } = await loadKeyFile(keyFile);
  if (before.changes.length > 0) {
    const profile = await readOwnProfile(meDir, publicKey);
    commit(
      meDir,
      before.changes.map((c) => c.path),
      `Publish ${now()}`,
      {
        name: profile?.handle ?? publicKey.slice(0, 16),
        email: `${publicKey}@nntp2.invalid`,
      },
    );
  }
  let pushed = false;
  if (unpushed(meDir) > 0) {
    try {
      await push(meDir);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // Signed in to `gh` is not yet signed in for git.
      const signIn = /could not read Username for 'https:\/\/github\.com/.test(message)
        ? `\nGit is not signed in to GitHub. Run "gh auth login", then "gh auth setup-git".`
        : "";
      throw new PublishError(
        `the push failed: ${message}${signIn}\n` +
          `Your changes are committed. Run "nntp2 repository publish" again to push them.`,
      );
    }
    pushed = true;
  }
  return { committed: before.changes.map((c) => c.path), pushed, state: await publishState(meDir, keyFile, branch) };
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.lstat(file);
    return true;
  } catch (e) {
    if (isMissing(e)) return false;
    throw e;
  }
}

function isMissing(e: unknown): boolean {
  return e instanceof Error && "code" in e && e.code === "ENOENT";
}
