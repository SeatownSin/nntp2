/**
 * Everything this tool asks of git: questions about a content repository,
 * committing and pushing your own, and cloning and fetching connections. Node only: a browser has no git.
 */
import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { githubRepository, httpsAddress } from "./githubaddress.ts";
import type { Change } from "./views.ts";

/**
 * Makes git fail where it would ask for a password. What is typed would go to
 * the host that asked, and a stranger chose that host.
 */
const NEVER_ASK = {
  GIT_TERMINAL_PROMPT: "0",
  // Empty, and not left out: git then looks no further, in `core.askPass` or `SSH_ASKPASS`.
  GIT_ASKPASS: "",
  SSH_ASKPASS: "",
  // Git Credential Manager opens a window unless it is told not to.
  GCM_INTERACTIVE: "never",
} as const;

/**
 * Settings for every run of git. The path of an image in a copy can pass 200
 * characters before the folder nntp2 is in is counted, and git on Windows
 * stops at 260 without `core.longpaths`. Other systems have no such limit, and
 * their git ignores it.
 */
const EVERY_RUN = ["-c", "core.longpaths=true"] as const;

function git(dir: string, args: readonly string[]): { status: number | null; stdout: string } {
  const result = spawnSync("git", [...EVERY_RUN, "-C", dir, ...args], {
    encoding: "utf8",
    env: { ...process.env, ...NEVER_ASK },
  });
  if (result.error !== undefined) throw new Error(`could not run git: ${result.error.message}`);
  return { status: result.status, stdout: result.stdout };
}

/** Reports whether `dir` is the top of a git working tree. */
export function isRepository(dir: string): boolean {
  const { status, stdout } = git(dir, ["rev-parse", "--show-toplevel"]);
  // `native` gives the name as the disk has it, where case does not tell two names apart.
  return status === 0 && fs.realpathSync.native(stdout.trim()) === fs.realpathSync.native(dir);
}

/** Reports whether git ignores `file`, a path relative to the repository at `dir`. */
export function isIgnored(dir: string, file: string): boolean {
  // --no-index answers for the path as a pattern match, even if it is tracked.
  return git(dir, ["check-ignore", "-q", "--no-index", "--", file]).status === 0;
}

/** Reports whether git tracks `file`, a path relative to the repository at `dir`. */
export function isTracked(dir: string, file: string): boolean {
  return git(dir, ["ls-files", "--error-unmatch", "--", file]).status === 0;
}

/**
 * The environment for pushing to your own repository, signed in however git on
 * this computer is, or with the token. Git must never stop to ask for a
 * password or a host key: there may be no terminal.
 */
export function quietEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return {
    ...env,
    ...NEVER_ASK,
    GIT_SSH_COMMAND: env["GIT_SSH_COMMAND"] ?? `${sshCommand(env) ?? "ssh"} -o BatchMode=yes`,
    ...(env["NNTP2_GITHUB_TOKEN"] ? githubTokenConfig(env) : {}),
  };
}

/** The `core.sshCommand` that git has for each set of variables that say where its settings are. */
const sshCommands = new Map<string, string | undefined>();

/**
 * The `core.sshCommand` the user set up, or undefined. People on Windows set
 * it to use the SSH keys that Windows holds, and `GIT_SSH_COMMAND` would
 * override it. Asked once for each place git's settings can be.
 */
function sshCommand(env: NodeJS.ProcessEnv): string | undefined {
  const where = [
    "GIT_CONFIG_GLOBAL",
    "GIT_CONFIG_SYSTEM",
    "GIT_CONFIG_NOSYSTEM",
    "HOME",
    "USERPROFILE",
    "XDG_CONFIG_HOME",
  ];
  const key = JSON.stringify(where.map((name) => env[name]));
  if (!sshCommands.has(key)) {
    // From the temporary folder, which is no repository, so no repository's own settings are read.
    const { stdout } = spawnSync("git", ["config", "--get", "core.sshCommand"], {
      cwd: os.tmpdir(),
      encoding: "utf8",
      env,
    });
    sshCommands.set(key, stdout?.trim() || undefined);
  }
  return sshCommands.get(key);
}

/**
 * Settings, for one run of git, that make it use the token in
 * `NNTP2_GITHUB_TOKEN` for github.com and no other host. The helper reads
 * the token from the environment, so it is never in a URL, in a file, in an
 * argument or in what git prints.
 */
function githubTokenConfig(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const helper = `!f() { test "$1" = get && printf 'username=x-access-token\\npassword=%s\\n' "$NNTP2_GITHUB_TOKEN"; }; f`;
  const settings = [
    // Empty drops the helpers set up on this machine, which would answer first or save the token.
    ["credential.https://github.com.helper", ""],
    ["credential.https://github.com.helper", helper],
    // A token works only over HTTPS. Remotes and profiles keep the address they have.
    ["url.https://github.com/.insteadOf", "git@github.com:"],
    ["url.https://github.com/.insteadOf", "ssh://git@github.com/"],
  ] as const;
  return moreConfig(env, settings);
}

/** The variables that add `settings` to those that `env` already gives git. */
function moreConfig(env: NodeJS.ProcessEnv, settings: readonly (readonly [string, string])[]): NodeJS.ProcessEnv {
  const first = Number(env["GIT_CONFIG_COUNT"] ?? 0);
  const out: NodeJS.ProcessEnv = { GIT_CONFIG_COUNT: String(first + settings.length) };
  settings.forEach(([key, value], i) => {
    out[`GIT_CONFIG_KEY_${first + i}`] = key;
    out[`GIT_CONFIG_VALUE_${first + i}`] = value;
  });
  return out;
}

/** `env` without the token, which is for publishing and nothing else. */
function withoutToken(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const rest = { ...env };
  delete rest["NNTP2_GITHUB_TOKEN"];
  return rest;
}

/**
 * The environment for reading `location`: with no sign-in of any kind, not even
 * one that git on this computer has. Content repositories are public. See
 * "Reading and publishing" in the README.
 */
export function anonymousEnv(location: string, env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const quiet = quietEnv(withoutToken(env));
  const repository = githubRepository(location);
  const address = repository === undefined ? location : httpsAddress(repository);
  return {
    ...quiet,
    // `readFrom` looks for what git says in English.
    LC_ALL: "C",
    // For an SSH address on a host other than GitHub, which is read as it is written.
    GIT_SSH_COMMAND: `${quiet["GIT_SSH_COMMAND"]} -o PreferredAuthentications=none`,
    ...moreConfig(quiet, [
      // Empty drops every helper set up on this computer, also those for one host, such as gh.
      ["credential.helper", ""],
      // Git takes the longest match, so the whole address wins over any rule that would turn it into an SSH one.
      [`url.${address}.insteadOf`, location],
    ]),
  };
}

/** What git says when a host wants to know who is asking. GitHub also does for a repository that is not there. */
const ASKS = /could not read (Username|Password)|Authentication failed|Permission denied \(/i;

/** Runs git to read from `location`, with no sign-in. */
async function readFrom(location: string, args: readonly string[], cwd?: string): Promise<string> {
  try {
    return await gitAsync(args, cwd, anonymousEnv(location));
  } catch (e) {
    if (!(e instanceof Error) || !ASKS.test(e.message)) throw e;
    throw new Error("This repository asks for a sign-in. Content repositories must be public.", { cause: e });
  }
}

/** Tries to read `location`. Returns why it could not. */
export async function readProblem(location: string): Promise<string | undefined> {
  try {
    await readFrom(location, ["ls-remote", "--quiet", "--", location, "HEAD"]);
    return undefined;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** Which version of git this is, in its own words. Throws when there is none. */
export async function gitVersion(): Promise<string> {
  return (await gitAsync(["--version"])).trim();
}

/** Runs git without blocking. Throws an Error holding git's message on failure. */
function gitAsync(args: readonly string[], cwd?: string, env = quietEnv()): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("git", [...EVERY_RUN, ...args], { cwd, env, timeout: 60_000 }, (error, stdout, stderr) => {
      if (error === null) {
        resolve(stdout);
        return;
      }
      const message = stderr
        .trim()
        .split("\n")
        .filter((l) => !l.startsWith("warning:"))
        .join(" ");
      reject(new Error(message || error.message));
    });
  });
}

/**
 * Tells git to keep every file as it is. A signature covers the exact bytes
 * of a file, and git can be set up to change line endings and more.
 */
const KEEP_BYTES = "* -text -filter -ident -working-tree-encoding";

/**
 * Makes git keep the exact bytes of every file in the clone at `dir`,
 * whatever the user's settings and the repository's own `.gitattributes`
 * say. Returns whether the clone was not set up that way before. If so, its
 * files may already have been changed: git now sees that they differ from
 * what is committed, and what is staged is unstaged, but no file is touched.
 */
export async function keepBytes(dir: string): Promise<boolean> {
  // `info/attributes` outranks every other attributes file and `core.autocrlf`, and is never published.
  const attributes = await gitPath(dir, "info/attributes");
  const before = fs.existsSync(attributes) ? fs.readFileSync(attributes, "utf8") : "";
  if (before.split(/\r?\n/).includes(KEEP_BYTES)) return false;
  const gap = before === "" || before.endsWith("\n") ? "" : "\n";
  fs.mkdirSync(path.dirname(attributes), { recursive: true });
  fs.writeFileSync(attributes, `${before}${gap}${KEEP_BYTES}\n`);
  // The index holds sizes and times noted under the old settings, and git would trust them.
  fs.rmSync(await gitPath(dir, "index"), { force: true });
  await gitAsync(["reset", "--quiet"], dir);
  return true;
}

/** Where git keeps `name`, a path in its own directory, for the clone at `dir`. */
export async function gitPath(dir: string, name: string): Promise<string> {
  return path.resolve(dir, (await gitAsync(["rev-parse", "--git-path", name], dir)).replace(/\r?\n$/, ""));
}

/**
 * Clones `url` into `dir`, which must not exist yet or be empty. With
 * `branch`, shows what that branch holds if the repository has it, and the
 * default branch if not. Reads it with no sign-in, also when it is your own.
 */
export async function clone(url: string, dir: string, branch?: string): Promise<void> {
  // No file may be written before `keepBytes`, or git could change its bytes.
  await readFrom(url, ["clone", "--quiet", "--no-checkout", "--", url, dir]);
  await keepBytes(dir);
  if (branch !== undefined && hasRemoteBranch(dir, branch)) {
    await gitAsync(["reset", "--hard", "--quiet", `refs/remotes/origin/${branch}`], dir);
  } else if (hasCommits(dir)) {
    await gitAsync(["reset", "--hard", "--quiet"], dir);
  }
}

/** The most files that `peek` reads. Each can be a request of its own, and a stranger made the repository. */
const PEEK_FILES = 10;

/**
 * Reads a few files of the repository at `url` without keeping a copy of it.
 * `wanted` gives the path to read for a name at the top of the tree, if any.
 * Returns the bytes of each that is there, by the name. `branch` is as for
 * `clone`.
 */
export async function peek(
  url: string,
  wanted: (name: string) => string | undefined,
  branch?: string,
): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nntp2-peek-"));
  try {
    // The trees alone. Git asks for each file as it is read.
    const only = ["--no-checkout", "--depth=1", "--no-single-branch", "--filter=blob:none"];
    await readFrom(url, ["clone", "--quiet", ...only, "--", url, dir]);
    const found = new Map<string, Uint8Array<ArrayBuffer>>();
    if (!hasCommits(dir)) return found;
    const ref = branch !== undefined && hasRemoteBranch(dir, branch) ? `refs/remotes/origin/${branch}` : "HEAD";
    const names = (await readFrom(url, ["ls-tree", "--name-only", "-z", ref], dir)).split("\0");
    const files = names.flatMap((name) => {
      const file = wanted(name);
      return file === undefined ? [] : [{ name, file }];
    });
    for (const { name, file } of files.slice(0, PEEK_FILES)) {
      if ((await readFrom(url, ["ls-tree", "--name-only", ref, "--", file], dir)) === "") continue;
      // As text: a signed file is UTF-8, and one that is not fails its check either way.
      found.set(name, new TextEncoder().encode(await readFrom(url, ["cat-file", "blob", `${ref}:${file}`], dir)));
    }
    return found;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** Whether `origin` had `branch` when it was last fetched. No network. */
export function hasRemoteBranch(dir: string, branch: string): boolean {
  return git(dir, ["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${branch}`]).status === 0;
}

/** The branch checked out at `dir`, or undefined when there is none. */
export function currentBranch(dir: string): string | undefined {
  const { status, stdout } = git(dir, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
  return status === 0 ? stdout.trim() : undefined;
}

/** Whether the clone at `dir` has any commit checked out. */
export function hasCommits(dir: string): boolean {
  return git(dir, ["rev-parse", "--verify", "--quiet", "HEAD"]).status === 0;
}

/**
 * Checks out `branch` in a fresh clone of your own repository: the one at
 * `origin` if it is there, else a new one from what is checked out.
 */
export async function checkoutBranch(dir: string, branch: string): Promise<void> {
  if (currentBranch(dir) === branch) return;
  const from = hasRemoteBranch(dir, branch) ? ["--track", `origin/${branch}`] : ["--no-track", "HEAD"];
  await gitAsync(["checkout", "--quiet", "-b", branch, ...from], dir);
}

/**
 * Fetches the clone at `dir` and resets it to what its upstream branch
 * holds now, even when the owner rewrote their history. With `branch`, it
 * is reset to that branch if the owner has it, and to the default branch if
 * not, so a branch they deleted stops showing. A file whose bytes git
 * changed in an older copy gets the right ones. Untracked files are
 * left alone: the tool never writes them, so a person put them there. A
 * repository with nothing pushed yet has no upstream branch, and is left as
 * it is.
 */
export async function update(dir: string, branch?: string): Promise<void> {
  await readFrom(remoteUrl(dir) ?? "", ["fetch", "--quiet", "--force", "--prune"], dir);
  const target = branch !== undefined && hasRemoteBranch(dir, branch) ? `refs/remotes/origin/${branch}` : "@{upstream}";
  if (git(dir, ["rev-parse", "--verify", "--quiet", target]).status !== 0) return;
  await keepBytes(dir);
  await gitAsync(["reset", "--hard", "--quiet", target], dir);
}

/** The bytes of `file`, a path relative to the repository, as committed at `HEAD`. */
export function committedBytes(dir: string, file: string): Uint8Array<ArrayBuffer> {
  const bytes = fileAt(dir, "HEAD", file);
  if (bytes === undefined) throw new Error(`could not read what is committed at ${file}`);
  return bytes;
}

/** The bytes of `file`, a path relative to the repository, in `commit`, or undefined when it has no such file. */
export function fileAt(dir: string, commit: string, file: string): Uint8Array<ArrayBuffer> | undefined {
  const result = spawnSync("git", [...EVERY_RUN, "-C", dir, "cat-file", "blob", `${commit}:${file}`], {
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error !== undefined) throw new Error(`could not run git: ${result.error.message}`);
  return result.status === 0 ? new Uint8Array(result.stdout) : undefined;
}

/** Puts `file`, a path relative to the repository, back to what is committed at `HEAD`. */
export async function restore(dir: string, file: string): Promise<void> {
  await gitAsync(["checkout", "--quiet", "HEAD", "--", file], dir);
}

/**
 * The names at the top of the tree committed at `HEAD`, or none when the
 * repository has no commits yet. Only what is committed counts, so ignored
 * and untracked files, such as a key file, are not listed.
 */
export function committedTopLevel(dir: string): string[] {
  if (git(dir, ["rev-parse", "--verify", "--quiet", "HEAD"]).status !== 0) return [];
  const { status, stdout } = git(dir, ["ls-tree", "--name-only", "-z", "HEAD"]);
  if (status !== 0) throw new Error(`could not list the files in ${dir}`);
  return stdout.split("\0").filter((n) => n !== "");
}

/**
 * The URL of the clone's `origin` remote, or undefined if it has none. It is
 * the one in the clone's own settings: `git remote get-url` would apply the
 * user's own rules for addresses, which can turn it into another.
 */
export function remoteUrl(dir: string): string | undefined {
  const { status, stdout } = git(dir, ["config", "--local", "--get", "remote.origin.url"]);
  return status === 0 ? stdout.trim() : undefined;
}

/** Where the clone at `dir` pushes, when that is not the URL of `origin`. */
export function pushUrl(dir: string): string | undefined {
  const { status, stdout } = git(dir, ["config", "--local", "--get", "remote.origin.pushurl"]);
  return status === 0 ? stdout.trim() : undefined;
}

/** Makes the clone at `dir` push to `url`, and leaves where it is read from. */
export async function setPushUrl(dir: string, url: string): Promise<void> {
  await gitAsync(["remote", "set-url", "--push", "--", "origin", url], dir);
}

/**
 * The paths under `paths` that differ from what is committed: changed,
 * added, deleted or untracked, each relative to the repository. Ignored
 * files are left out. No network.
 */
export function changes(dir: string, paths: readonly string[]): Pick<Change, "path" | "kind">[] {
  const { status, stdout } = git(dir, ["status", "--porcelain", "-z", "--untracked-files=all", "--", ...paths]);
  if (status !== 0) throw new Error(`could not read the status of ${dir}`);
  const out: Pick<Change, "path" | "kind">[] = [];
  const parts = stdout.split("\0");
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i]!;
    if (entry.length < 4) continue;
    // Two letters: the index, then the working tree, which is what gets committed.
    const status = entry.slice(0, 2);
    const kind = status[1] === "D" || status === "D " ? "removed" : /[?ARC]/.test(status) ? "new" : "changed";
    out.push({ path: entry.slice(3), kind });
    // A rename or copy is followed by the path it came from.
    if (entry[0] === "R" || entry[0] === "C") {
      const from = parts[++i];
      if (entry[0] === "R" && from !== undefined && from !== "") out.push({ path: from, kind: "removed" });
    }
  }
  return out;
}

/** Who a commit is by. */
export interface Author {
  readonly name: string;
  readonly email: string;
}

/**
 * Commits exactly `paths`, as they are in the working tree, and nothing else
 * that may be staged. The author and committer are `author`, whatever the
 * user's own git configuration says.
 */
export function commit(dir: string, paths: readonly string[], message: string, author: Author): void {
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: author.name,
    GIT_AUTHOR_EMAIL: author.email,
    GIT_COMMITTER_NAME: author.name,
    GIT_COMMITTER_EMAIL: author.email,
  };
  const run = (args: readonly string[]) => {
    const result = spawnSync("git", [...EVERY_RUN, "-C", dir, "-c", "commit.gpgsign=false", ...args], {
      encoding: "utf8",
      env,
    });
    if (result.error !== undefined) throw new Error(`could not run git: ${result.error.message}`);
    if (result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr.trim()}`);
  };
  run(["add", "-A", "--", ...paths]);
  run(["commit", "--quiet", "--no-verify", "-m", message, "--", ...paths]);
}

/**
 * The commits that `origin` has, as arguments for `git rev-list`: those of the upstream branch, or with no
 * upstream yet, of every branch of `origin`. No network: they are as last fetched or pushed.
 */
function published(dir: string): string[] {
  const hasUpstream = git(dir, ["rev-parse", "--verify", "--quiet", "@{upstream}"]).status === 0;
  return [hasUpstream ? "@{upstream}" : "--remotes=origin"];
}

/** How many commits that `tip` has are not published. No network. */
export function unpushed(dir: string, tip = "HEAD"): number {
  return unpushedCommits(dir, tip).length;
}

function unpushedCommits(dir: string, tip = "HEAD"): string[] {
  return hasCommits(dir) ? listCommits(dir, [tip, "--not", ...published(dir)]) : [];
}

function listCommits(dir: string, range: readonly string[]): string[] {
  const out = gitOn(dir, ["rev-list", ...range], "").toString("utf8");
  return out.split("\n").filter((line) => line !== "");
}

/** The commit checked out at `dir`, by its hash, or undefined when there is none. */
export function headCommit(dir: string): string | undefined {
  const { status, stdout } = git(dir, ["rev-parse", "--verify", "--quiet", "HEAD"]);
  return status === 0 ? stdout.trim() : undefined;
}

/**
 * The newest commit that both `HEAD` and `origin` have, or undefined when
 * there is none. It is not always the upstream branch, which can have
 * commits that are not here.
 */
export function publishedBase(dir: string): string | undefined {
  const [from] = published(dir);
  const refs =
    from === "@{upstream}"
      ? [from]
      : gitOn(dir, ["for-each-ref", "--format=%(refname)", "refs/remotes/origin"], "")
          .toString("utf8")
          .split("\n")
          .filter((line) => line !== "");
  if (refs.length === 0) return undefined;
  const { status, stdout } = git(dir, ["merge-base", "HEAD", ...refs]);
  if (status !== 0 && status !== 1) throw new Error(`could not compare ${dir} with what is published`);
  return status === 0 ? stdout.trim() : undefined;
}

/** Runs git on `input`, and gives the bytes it prints. */
function gitOn(dir: string, args: readonly string[], input: string): Buffer {
  const result = spawnSync("git", [...EVERY_RUN, "-C", dir, ...args], { input, maxBuffer: 1024 * 1024 * 1024 });
  if (result.error !== undefined) throw new Error(`could not run git: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`git ${args[0]} failed in ${dir}: ${result.stderr.toString().trim()}`);
  return result.stdout;
}

/** A file that a commit changed. */
export interface Committed {
  /** Relative to the repository. */
  readonly path: string;
  /** Names the bytes it has after the commit, or had before one that removed it. See `blobs`. */
  readonly blob: string;
  /** Whether the commit removed it. */
  readonly removed: boolean;
}

/** The files that each unpushed commit of `tip` changed. A commit that changed none has an empty list. */
export function unpushedFiles(dir: string, tip = "HEAD"): Committed[][] {
  return filesOf(dir, unpushedCommits(dir, tip));
}

/** The files that each published commit changed. No network. */
export function publishedFiles(dir: string): Committed[][] {
  return filesOf(dir, listCommits(dir, published(dir)));
}

function filesOf(dir: string, commits: readonly string[]): Committed[][] {
  const files = new Map<string, Committed[]>(commits.map((commit) => [commit, []]));
  if (files.size === 0) return [];
  const args = ["diff-tree", "--stdin", "--root", "--raw", "--no-abbrev", "--no-renames", "-r", "-m", "-z"];
  let of: Committed[] | undefined;
  const parts = gitOn(dir, args, [...files.keys(), ""].join("\n"))
    .toString("utf8")
    .split("\0");
  // Each commit, then for each file `:<modes> <before> <after> <status>` and its path.
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    if (!part.startsWith(":")) {
      of = files.get(part) ?? of;
      continue;
    }
    const [, , before, after, status] = part.split(" ") as [string, string, string, string, string];
    const removed = status === "D";
    of?.push({ path: parts[++i]!, blob: removed ? before : after, removed });
  }
  return [...files.values()];
}

/**
 * The names that git gives to a file with these bytes: one for each kind of
 * repository, by the hash that it uses. Worked out here and not by git, so
 * that a secret can be looked for without giving it to another program.
 */
export function blobNames(bytes: Uint8Array): string[] {
  return ["sha1", "sha256"].map((hash) =>
    createHash(hash).update(`blob ${bytes.length}\0`).update(bytes).digest("hex"),
  );
}

/** The bytes that each of `names` stands for. All in one run of git, because there can be many. */
export function blobs(dir: string, names: readonly string[]): Map<string, Uint8Array<ArrayBuffer>> {
  const found = new Map<string, Uint8Array<ArrayBuffer>>();
  if (names.length === 0) return found;
  const out = gitOn(dir, ["cat-file", "--batch"], [...new Set(names), ""].join("\n"));
  // Each is `<name> blob <size>`, a line end, the bytes and a line end.
  for (let at = 0; at < out.length;) {
    const end = out.indexOf("\n", at);
    const [name, type, size] = out.toString("utf8", at, end).split(" ");
    at = end + 1;
    if (type !== "blob") continue;
    found.set(name!, new Uint8Array(out.subarray(at, at + Number(size))));
    at += Number(size) + 1;
  }
  return found;
}

/**
 * The largest push, in bytes, that git sends over HTTPS with its length given
 * first. Git's own limit is 1 MiB, which one image can pass. It sends more than
 * that in chunks, and a server or a proxy on the way can refuse those with
 * "HTTP 400".
 */
const POST_BUFFER = 500_000_000;

/**
 * Pushes `commit` to the branch of `origin` named as the current one, and
 * makes that the upstream. It takes a hash, and not whatever `HEAD` is by
 * now, so that what is pushed is what the caller checked.
 */
export async function push(dir: string, commit: string): Promise<void> {
  const branch = currentBranch(dir);
  if (branch === undefined) throw new Error(`${dir} is on no branch`);
  const ref = `refs/heads/${branch}`;
  await gitAsync(["-c", `http.postBuffer=${POST_BUFFER}`, "push", "--quiet", "origin", `${commit}:${ref}`], dir);
  // What `push -u` does. It does nothing when it is given a hash.
  await gitAsync(["config", `branch.${branch}.remote`, "origin"], dir);
  await gitAsync(["config", `branch.${branch}.merge`, ref], dir);
}

/**
 * Deletes `branch` from `origin`, if it is there. Refuses the default
 * branch, which is what everyone else reads. Returns whether it deleted one.
 */
export async function deleteRemoteBranch(dir: string, branch: string): Promise<boolean> {
  const head = await gitAsync(["ls-remote", "--symref", "origin", "HEAD"], dir);
  if (head.split("\n").some((l) => l.startsWith(`ref: refs/heads/${branch}\t`))) {
    throw new Error(`${branch} is the default branch of ${remoteUrl(dir)}. Not deleting it.`);
  }
  if ((await gitAsync(["ls-remote", "origin", `refs/heads/${branch}`], dir)).trim() === "") return false;
  await gitAsync(["push", "--quiet", "origin", "--delete", `refs/heads/${branch}`], dir);
  return true;
}

// The rest is for the code repository, which `src/update.ts` brings up to date.

/** Where `origin` had `main` when it was last fetched. */
export const ORIGIN_MAIN = "refs/remotes/origin/main";

/**
 * Fetches `main` from `origin`, and nothing else. Changes no file that is
 * checked out. This is code and no content, and a fork of it can be private, so
 * it may use the sign-in that git has, but not the token.
 */
export async function fetchMain(dir: string): Promise<void> {
  // Both names, so that it works whatever the clone is set up to fetch.
  await gitAsync(
    ["fetch", "--quiet", "--no-tags", "origin", `+refs/heads/main:${ORIGIN_MAIN}`],
    dir,
    quietEnv(withoutToken(process.env)),
  );
}

/** When anything was last fetched into the clone at `dir`, as an ISO time. A fetch that failed does not count. */
export async function lastFetchOf(dir: string): Promise<string | undefined> {
  const stat = fs.statSync(await gitPath(dir, "FETCH_HEAD"), { throwIfNoEntry: false });
  return stat === undefined || stat.size === 0 ? undefined : stat.mtime.toISOString();
}

/** One commit, as its log has it. */
export interface Logged {
  readonly commit: string;
  readonly subject: string;
  /** When it was committed, as an ISO time in UTC. */
  readonly date: string;
}

/** Undefined when git knows no such commit. */
function log(dir: string, args: readonly string[]): Logged[] | undefined {
  const format = "--format=%H%x09%cI%x09%s";
  // A setting of the user's can add lines about signatures.
  const { status, stdout } = git(dir, ["-c", "log.showSignature=false", "log", format, ...args, "--"]);
  if (status !== 0) return undefined;
  return stdout
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const [commit, date, ...subject] = line.split("\t");
      // Git gives the offset of whoever made the commit.
      return { commit: commit!, subject: subject.join("\t"), date: new Date(date!).toISOString() };
    });
}

/** The commit that `ref` names, or undefined when there is none. */
export const commitAt = (dir: string, ref: string): Logged | undefined => log(dir, ["-1", ref])?.[0];

/** The commits that `to` has and `from` does not, newest first, without merge commits. */
export function commitsBetween(dir: string, from: string, to: string): Logged[] {
  const commits = log(dir, ["--no-merges", `${from}..${to}`]);
  if (commits === undefined) throw new Error(`could not read the log of ${dir}`);
  return commits;
}

/** Whether `to` has every commit that `from` has, so that going from one to the other loses nothing. */
export function isAhead(dir: string, from: string, to: string): boolean {
  return git(dir, ["merge-base", "--is-ancestor", from, to]).status === 0;
}

/** The files that differ between two commits. A file that moved is one removed and one added. */
export function changedBetween(dir: string, from: string, to: string): Pick<Change, "path" | "kind">[] {
  const { status, stdout } = git(dir, ["diff-tree", "-r", "--no-renames", "--name-status", "-z", from, to]);
  if (status !== 0) throw new Error(`could not compare ${from} and ${to} in ${dir}`);
  const out: Pick<Change, "path" | "kind">[] = [];
  const parts = stdout.split("\0");
  // A letter, then the path it is about.
  for (let i = 0; i + 1 < parts.length; i += 2) {
    out.push({ path: parts[i + 1]!, kind: parts[i] === "A" ? "new" : parts[i] === "D" ? "removed" : "changed" });
  }
  return out;
}

/** Whether any file that git tracks differs from what is committed, staged or not. Writes nothing. */
export function hasTrackedChanges(dir: string): boolean {
  // Without the first option, git may write down the sizes and times that it looked up.
  const { status, stdout } = git(dir, ["--no-optional-locks", "status", "--porcelain", "--untracked-files=no"]);
  if (status !== 0) throw new Error(`could not read the status of ${dir}`);
  return stdout !== "";
}

/** Whether there is any file under `file`, a path relative to the repository, that git does not track, ignored or not. */
export function hasUntracked(dir: string, file: string): boolean {
  const { status, stdout } = git(dir, ["ls-files", "--others", "-z", "--", `:(literal)${file}`]);
  if (status !== 0) throw new Error(`could not list the files in ${dir}`);
  return stdout !== "";
}

/** Moves the branch checked out at `dir` forward to `commit`, with its files. Refuses to do anything else. */
export async function fastForward(dir: string, commit: string): Promise<void> {
  await gitAsync(["merge", "--quiet", "--ff-only", commit], dir);
}
