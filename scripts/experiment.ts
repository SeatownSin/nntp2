/**
 * Experiments: every user on a branch of their real content repository, in
 * checkouts of their own, so nothing touches `me/` or the default branch.
 *
 *     npm run experiment -- start <branch> [me | <simulated user>]...
 *     npm run experiment -- reset <branch>
 *     npm run experiment -- list
 *
 * The checkouts are in `nntp2-experiments/<branch>/<user>/`, beside the main
 * checkout. Each uses the user's own key file where it is, and never a copy.
 * See "Experiments on a branch" in the README.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { branchName, config, experimentsDirIn, root, simulationDirIn } from "../src/config.ts";
import { currentBranch, deleteRemoteBranch, isRepository, pushUrl, remoteUrl } from "../src/git.ts";
import { ownAddresses } from "../src/githubaddress.ts";
import { loadKeyFile } from "../src/own/keyfile.ts";
import { initRepository } from "../src/own/repository.ts";

const USAGE = `usage:
  npm run experiment -- start <branch> [me | <simulated user>]...   make a checkout on the branch for each user
  npm run experiment -- reset <branch>                              delete the branch everywhere, and the checkouts
  npm run experiment -- list                                        list the experiments on this machine`;

class UsageError extends Error {}

interface User {
  readonly name: string;
  readonly meDir: string;
  readonly keyFile: string;
}

/** The directory that holds the main checkout, also when run from a worktree. */
function beside(): string {
  const { status, stdout } = spawnSync("git", ["-C", root, "rev-parse", "--path-format=absolute", "--git-common-dir"], {
    encoding: "utf8",
  });
  if (status !== 0) throw new Error(`${root} is not a git checkout`);
  return path.resolve(stdout.trim(), "../..");
}

const parent = beside();
const simDir = simulationDirIn(parent);
const experimentsDir = experimentsDirIn(parent);

async function directories(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

/** You and each simulated user, with their real `me/`. */
async function allUsers(): Promise<User[]> {
  const users: User[] = [{ name: "me", meDir: config.meDir, keyFile: config.keyFile }];
  for (const name of await directories(simDir)) {
    const meDir = path.join(simDir, name, "me");
    if (name !== "me" && isDirectoryRepository(meDir))
      users.push({ name, meDir, keyFile: path.join(meDir, "identity.key") });
  }
  return users;
}

function isDirectoryRepository(dir: string): boolean {
  try {
    return isRepository(dir);
  } catch {
    return false;
  }
}

/** Named users, or everyone, with each identity once. */
async function chosen(names: readonly string[]): Promise<User[]> {
  const users = await allUsers();
  if (names.length > 0) {
    return names.map((name) => {
      const user = users.find((u) => u.name === name);
      if (user === undefined) throw new UsageError(`no user ${name}. There is ${users.map((u) => u.name).join(", ")}.`);
      return user;
    });
  }
  const seen = new Set<string>();
  const once: User[] = [];
  for (const user of users) {
    const { publicKey } = await loadKeyFile(user.keyFile);
    if (!seen.has(publicKey)) once.push(user);
    seen.add(publicKey);
  }
  return once;
}

async function start(branch: string, names: readonly string[]): Promise<void> {
  if (config.branch !== undefined)
    throw new Error("this checkout is already in an experiment. Run this from one that is not.");
  const failed: string[] = [];
  for (const user of await chosen(names)) {
    const dir = path.join(experimentsDir, branch, user.name);
    const meDir = path.join(dir, "me");
    if (isDirectoryRepository(meDir)) {
      console.log(`${user.name}: already on ${branch}`);
      continue;
    }
    try {
      const url = remoteUrl(user.meDir);
      if (url === undefined) throw new Error(`${user.meDir} has no origin`);
      await fs.mkdir(path.join(dir, "connections"), { recursive: true });
      await initRepository(meDir, user.keyFile, ownAddresses(url, pushUrl(user.meDir)), branch);
      // The settings a worktree or a command needs to act as this user here.
      const settings = {
        me: { dir: meDir },
        connections: { dir: path.join(dir, "connections") },
        identity: { keyFile: user.keyFile },
        branch,
      };
      await fs.writeFile(path.join(dir, "local.json"), JSON.stringify(settings, null, 2) + "\n");
      console.log(`${user.name}: ${meDir}`);
    } catch (e) {
      await fs.rm(dir, { recursive: true, force: true });
      failed.push(`${user.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if ((await directories(path.join(experimentsDir, branch))).length === 0) {
    await fs.rm(path.join(experimentsDir, branch), { recursive: true, force: true });
  }
  if (failed.length > 0) throw new Error(`could not start ${branch} for everyone:\n  ${failed.join("\n  ")}`);
}

async function reset(branch: string): Promise<void> {
  const dir = path.join(experimentsDir, branch);
  const names = await directories(dir);
  if (names.length === 0) throw new Error(`no experiment ${branch} in ${experimentsDir}`);
  // The branches first: if one cannot be reached, the checkouts stay, and running this again finishes it.
  for (const name of names) {
    const meDir = path.join(dir, name, "me");
    if (!isDirectoryRepository(meDir)) continue;
    const on = currentBranch(meDir);
    if (on !== branch) throw new Error(`${meDir} is on ${on ?? "no branch"}, not ${branch}. Not touching it.`);
    const deleted = await deleteRemoteBranch(meDir, branch);
    console.log(`${name}: ${deleted ? `deleted ${branch} from ${remoteUrl(meDir)}` : "had published nothing on it"}`);
  }
  await fs.rm(dir, { recursive: true, force: true });
  console.log(`Deleted ${dir}. Copies that anyone fetched, or that the host keeps, may remain.`);
}

async function list(): Promise<void> {
  const branches = await directories(experimentsDir);
  if (branches.length === 0) console.log("No experiments.");
  for (const b of branches) console.log(`${b}: ${(await directories(path.join(experimentsDir, b))).join(", ")}`);
}

const [command, name, ...rest] = process.argv.slice(2);
try {
  const branch = branchName(name ?? "");
  if (branch === "main" || branch === "master") throw new UsageError(`${branch} is not for experiments`);
  if (command === "list" && name === undefined) await list();
  else if (branch === undefined) throw new UsageError("give a command and a branch");
  else if (command === "start") await start(branch, rest);
  else if (command === "reset" && rest.length === 0) await reset(branch);
  else if (command === "dir" && rest.length === 0) console.log(path.join(experimentsDir, branch));
  else throw new UsageError(`unknown command ${command}`);
} catch (e) {
  console.error(`experiment: ${e instanceof Error ? e.message : String(e)}`);
  if (e instanceof UsageError) console.error(USAGE);
  process.exitCode = e instanceof UsageError ? 2 : 1;
}
