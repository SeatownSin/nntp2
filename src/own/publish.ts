/**
 * What is not published yet, and publishing it.
 * Takes every path as an argument. See `src/config.ts` for where they are.
 */
import { changes, commit, currentBranch, push, unpushed } from "../git.ts";
import { sizeText } from "../image.ts";
import { isReaction, type Item, reactionEmoji } from "../item.ts";
import { changesSince, FORMAT, now } from "../signed.ts";
import { readTree } from "../tree.ts";
import type { Change, PublishState } from "../views.ts";
import { keepBytesOf } from "./bytes.ts";
import { checkKeyIgnored, loadKeyFile } from "./keyfile.ts";
import { readOwnProfile } from "./profile.ts";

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
