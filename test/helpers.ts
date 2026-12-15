/** Throwaway git repositories and users for tests. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";
import { type Bytes, type Identity, newIdentity } from "../src/keys.ts";
import { writeProfile } from "../src/profile.ts";
import { createKeyFile } from "../src/own/keyfile.ts";
import { updateOwnProfile } from "../src/own/profile.ts";

/**
 * Why a test that runs a bash script cannot run on this system, or undefined
 * where it can. Pass it as the test's `skip`. On Windows the scripts in
 * `install/` and `scripts/` run in WSL, and Node starts only a `.exe` that it
 * finds on the path, so a stand-in for a program, such as `gh`, is not found.
 */
export const NEEDS_BASH =
  process.platform === "win32" ? "it runs bash scripts, which Windows runs only in WSL" : undefined;

/**
 * Makes a symbolic link at `at` to `target`, and says whether it could.
 * Windows lets only an administrator, or anyone in developer mode, make one:
 * elsewhere the test is skipped there.
 */
export function linkOrSkip(t: TestContext, target: string, at: string): boolean {
  try {
    fs.symlinkSync(target, at);
    return true;
  } catch (e) {
    if (process.platform !== "win32" || !(e instanceof Error && "code" in e && e.code === "EPERM")) throw e;
    t.skip("Windows makes a symbolic link only for an administrator, or in developer mode");
    return false;
  }
}

export function tempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), `nntp2-${prefix}-`));
}

export function git(dir: string, ...args: string[]): string {
  // Long paths as src/git.ts has them, which Windows needs.
  const settings = ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.longpaths=true"];
  const result = spawnSync("git", ["-C", dir, ...settings, ...args], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout;
}

/** A fresh, empty content repository. */
export function emptyRepo(): string {
  const dir = tempDir("me");
  git(dir, "init", "-q");
  return dir;
}

export interface RemoteUser {
  readonly identity: Identity;
  /** A bare repository standing in for their GitHub repository. */
  readonly url: string;
  /** Their own working copy, from which they push. */
  readonly work: string;
}

/** A user who has published a profile to a bare repository. */
export async function publishedUser(handle: string): Promise<RemoteUser> {
  const identity = await newIdentity();
  const url = tempDir(`${handle}-remote`);
  git(url, "init", "-q", "--bare", "-b", "main");
  const work = tempDir(`${handle}-work`);
  git(work, "init", "-q", "-b", "main");
  git(work, "remote", "add", "origin", url);
  await publishProfile({ identity, url, work }, handle);
  return { identity, url, work };
}

/** Signs a file in any version of the format, which the code in `src/` does only for the newest. */
export async function signedAt(
  identity: Identity,
  format: number | string,
  headers: readonly (readonly [string, string])[],
  body = "",
): Promise<Bytes> {
  const all = [["nntp2", String(format)], ["author", identity.publicKey], ...headers];
  const signed = new TextEncoder().encode(`${all.map(([key, value]) => `${key}: ${value}\n`).join("")}\n${body}`);
  return new TextEncoder().encode(`sig: ${await identity.sign(signed)}\n${new TextDecoder().decode(signed)}`);
}

/** Writes, commits and pushes a new profile for the user. */
export async function publishProfile(user: RemoteUser, handle: string, bio = ""): Promise<void> {
  const dir = path.join(user.work, user.identity.publicKey);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "profile.txt"), await writeProfile(user.identity, { handle, bio }));
  git(user.work, "add", "-A");
  git(user.work, "commit", "-qm", "profile");
  git(user.work, "push", "-q", "origin", "main");
}

export interface NewUser {
  readonly identity: Identity;
  /** A bare repository standing in for their new, empty GitHub repository. */
  readonly url: string;
  /** Their `me/`: a clone of `url`. */
  readonly me: string;
  readonly keyFile: string;
}

/**
 * A user who has just set up: `me/` is a clone of an empty bare repository,
 * with a key and a profile written and nothing committed yet.
 */
export async function newUser(handle: string): Promise<NewUser> {
  const url = tempDir(`${handle}-remote`);
  git(url, "init", "-q", "--bare", "-b", "main");
  const me = path.join(tempDir(`${handle}-ws`), "me");
  const result = spawnSync("git", ["clone", "-q", url, me], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const keyFile = path.join(me, "identity.key");
  const identity = await createKeyFile(me, keyFile);
  await updateOwnProfile(me, identity, { handle });
  return { identity, url, me, keyFile };
}

/** The files committed on the branch `me` is on, as the bare repository at `url` has them. */
export function remoteFiles(url: string, me: string): string[] {
  const branch = git(me, "symbolic-ref", "--short", "HEAD").trim();
  const result = spawnSync("git", ["-C", url, "ls-tree", "-r", "--name-only", branch], { encoding: "utf8" });
  return result.status === 0 ? result.stdout.split("\n").filter((l) => l !== "") : [];
}

/** The names in a user's `files/`. */
export function files(user: NewUser): string[] {
  const dir = path.join(user.me, user.identity.publicKey, "files");
  return fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
}
