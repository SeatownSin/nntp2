/**
 * Tests what fetching one repository needs, one thing at a time, and says
 * what to do about each that is wrong. Changes nothing.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { profileAt } from "./connections.ts";
import { SHELL } from "./files.ts";
import { gitVersion, isRepository, readProblem } from "./git.ts";
import { unreachable } from "./github.ts";
import { githubRepository } from "./githubaddress.ts";
import { type Connection, dirName } from "./profile.ts";
import { installer } from "./shell.ts";
import type { Check, Troubleshooting } from "./views.ts";

/**
 * Tests everything that fetching `location` needs. `connection` is the one it
 * belongs to, if the user has added it. `dir` holds the copies.
 */
export async function troubleshoot(
  dir: string,
  location: string,
  connection?: Connection,
  branch?: string,
): Promise<Troubleshooting> {
  const reading = readProblem(location);
  const [git, here, gitHub, problem] = await Promise.all([
    checkGit(),
    checkCopy(dir, connection),
    githubRepository(location) === undefined ? undefined : checkGitHub(reading),
    reading,
  ]);
  const checks = [git, ...(gitHub === undefined ? [] : [gitHub]), checkReading(problem)];
  // When it cannot be read, this would only fail again.
  if (problem === undefined) checks.push(await checkProfile(location, connection, branch));
  // The same advice once, under the first test that calls for it.
  const given = new Set<string>();
  const once = [...checks, here].map(({ fix, ...check }): Check => {
    if (fix === undefined || given.has(fix)) return check;
    given.add(fix);
    return { ...check, fix };
  });
  return { location, checks: once };
}

async function checkGit(): Promise<Check> {
  const name = "Git is installed";
  try {
    return { name, result: "ok", detail: await gitVersion() };
  } catch (e) {
    return { name, result: "problem", detail: message(e), fix: `Run ${installer(SHELL)}, then restart the app.` };
  }
}

/** `reading` is what stops git reading the address. */
async function checkGitHub(reading: Promise<string | undefined>): Promise<Check> {
  const name = "GitHub can be reached";
  const [offline, problem] = await Promise.all([unreachable(), reading]);
  if (offline === undefined) return { name, result: "ok", detail: "GitHub answered this computer." };
  return {
    name,
    // Only its API did not answer, which a fetch does not need.
    result: problem === undefined ? "note" : "problem",
    detail: offline,
    fix: "Check that you are online, and open https://github.com in a browser. A VPN, a proxy or a firewall can block it. https://www.githubstatus.com says whether GitHub itself is down.",
  };
}

function checkReading(problem: string | undefined): Check {
  const name = "The address can be read without a sign-in";
  if (problem === undefined) return { name, result: "ok", detail: "It can be read." };
  const fix = fixFor(problem);
  return { name, result: "problem", detail: problem, ...(fix === undefined ? {} : { fix }) };
}

/** What to do about what git said, for the failures that people meet. */
const FIXES: readonly (readonly [RegExp, string])[] = [
  [
    /Could not resolve host/i,
    "This computer cannot find the host. Check that you are online, and the spelling of the address.",
  ],
  [/Host key verification failed/i, "This is an SSH address. Ask its owner for the one over HTTPS."],
  [
    /timed out|timeout|Connection refused|Failed to connect|Couldn't connect/i,
    "Something stops the connection, such as a firewall, a VPN or a proxy. Try another network.",
  ],
  [
    /certificate|SSL/i,
    "The connection is not trusted. Check the date and time of this computer, and whether a proxy or security software is in between.",
  ],
  [
    /asks for a sign-in|error: 403|not found|does not exist|does not appear to be a git repository/i,
    "Open the address in a browser while signed out. If nothing is there, the address is wrong, or the repository was renamed or is private. Content repositories must be public: ask its owner.",
  ],
];

function fixFor(problem: string): string | undefined {
  return FIXES.find(([said]) => said.test(problem))?.[1];
}

async function checkProfile(location: string, connection?: Connection, branch?: string): Promise<Check> {
  const name = "The repository has their profile";
  try {
    const { publicKey, handle } = await profileAt(location, branch);
    if (connection !== undefined && connection.publicKey !== publicKey) {
      return {
        name,
        result: "problem",
        detail: `The profile there is for ${publicKey}, and your connection is to ${connection.publicKey}.`,
        fix: "Ask them, some other way than this repository, whether they have a new key. Do not trust it until they say so.",
      };
    }
    return { name, result: "ok", detail: `${handle ?? "No handle"}, ${publicKey}` };
  } catch (e) {
    return {
      name,
      result: "problem",
      detail: message(e),
      fix: "Only its owner can put this right. Ask them to publish.",
    };
  }
}

/** Whether a copy can be written here, and whether the one that is here can be fetched into. */
async function checkCopy(dir: string, connection?: Connection): Promise<Check> {
  const name = "The copy on this computer is sound";
  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.access(dir, fs.constants.W_OK);
  } catch (e) {
    return { name, result: "problem", detail: message(e), fix: `Make sure that you may write in ${dir}.` };
  }
  if (connection === undefined) return { name, result: "ok", detail: "There is none yet, and one can be made." };
  const copy = path.join(dir, dirName(connection));
  if (!(await fs.stat(copy).catch(() => undefined))) {
    return { name, result: "ok", detail: 'There is none yet. "Fetch" makes one.' };
  }
  if (!isRepository(copy)) {
    return { name, result: "note", detail: `${copy} is not a git repository.`, fix: '"Fetch" replaces it.' };
  }
  // Git makes these while it works, and one is left behind when it is stopped.
  for (const lock of ["index.lock", "shallow.lock", "HEAD.lock"]) {
    const file = path.join(copy, ".git", lock);
    if (await fs.stat(file).catch(() => undefined)) {
      return {
        name,
        result: "problem",
        detail: `Git was stopped while it worked, and left ${file}.`,
        fix: `If nothing is being fetched now, delete ${copy}. "Fetch" makes it again.`,
      };
    }
  }
  return { name, result: "ok", detail: copy };
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
