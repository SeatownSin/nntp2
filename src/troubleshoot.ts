/**
 * Tests what fetching one repository needs, one thing at a time, and says
 * what to do about each that is wrong. Changes nothing.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { profileAt } from "./connections.ts";
import { gitVersion, isRepository, readProblem, type Way } from "./git.ts";
import { INSTALLER, signedInAs, takesToken, unreachable } from "./github.ts";
import { githubRepository } from "./githubaddress.ts";
import { type Connection, dirName } from "./profile.ts";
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
  const onGitHub = githubRepository(location) !== undefined;
  const [git, here, reading] = await Promise.all([
    checkGit(),
    checkCopy(dir, connection),
    onGitHub ? checkGitHub(location) : checkAddress(location),
  ]);
  const checks = [git, ...reading.checks];
  // Without a way to read it, this would only fail again.
  if (reading.works) checks.push(await checkProfile(location, connection, branch));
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
    return { name, result: "problem", detail: message(e), fix: `Run ${INSTALLER}, then restart the app.` };
  }
}

/** What was found about reading an address, and whether any way of reading it works. */
interface Reading {
  readonly works: boolean;
  readonly checks: readonly Check[];
}

/** An address that is not on GitHub has one way to be read. */
async function checkAddress(location: string): Promise<Reading> {
  const problem = await readProblem(location);
  return { works: problem === undefined, checks: [readCheck("Git can read the address", problem, true)] };
}

const WAY_CHECKS: readonly (readonly [Way, string])[] = [
  ["https", "Git can read it over HTTPS"],
  ["cli", "Git can read it with the GitHub CLI"],
  ["ssh", "Git can read it over SSH"],
];

async function checkGitHub(location: string): Promise<Reading> {
  const token = process.env["NNTP2_GITHUB_TOKEN"];
  const [offline, gh, taken, ...problems] = await Promise.all([
    unreachable(),
    signedInAs().then(
      (account) => ({ account, problem: undefined }),
      (e: unknown) => ({ account: undefined, problem: message(e) }),
    ),
    token ? takesToken(token) : undefined,
    ...WAY_CHECKS.map(([way]) => readProblem(location, way)),
  ]);
  const works = problems.includes(undefined);
  // What does not work only matters when nothing does.
  const failed = works ? "note" : "problem";

  const checks: Check[] = [
    offline === undefined
      ? { name: "GitHub can be reached", result: "ok", detail: "GitHub answered this computer." }
      : {
          name: "GitHub can be reached",
          result: failed,
          detail: offline,
          fix: "Check that you are online, and open https://github.com in a browser. A VPN, a proxy or a firewall can block it. https://www.githubstatus.com says whether GitHub itself is down.",
        },
    gh.problem === undefined
      ? { name: "The GitHub CLI is signed in", result: "ok", detail: `Signed in as ${gh.account}.` }
      : {
          name: "The GitHub CLI is signed in",
          result: "note",
          detail: gh.problem,
          fix: "Only a private repository needs this, and looking up more people than GitHub allows without it.",
        },
  ];
  if (token) {
    const name = "GitHub takes the token in NNTP2_GITHUB_TOKEN";
    checks.push(
      taken === false
        ? {
            name,
            result: failed,
            detail: "GitHub says that the token is wrong or has expired.",
            fix: "Make a new one as .env.example says, or take it out of .env. Then restart the app.",
          }
        : { name, result: "ok", detail: taken ? "GitHub took it." : "GitHub did not say." },
    );
  }
  WAY_CHECKS.forEach(([, name], i) => checks.push(readCheck(name, problems[i], !works)));
  return { works, checks };
}

/** One way of reading an address. It is a problem to fix only when it is `needed`. */
function readCheck(name: string, problem: string | undefined, needed: boolean): Check {
  if (problem === undefined) return { name, result: "ok", detail: "It can be read." };
  const fix = fixFor(problem);
  return { name, result: needed ? "problem" : "note", detail: problem, ...(fix === undefined ? {} : { fix }) };
}

/** What to do about what git said, for the failures that people meet. */
const FIXES: readonly (readonly [RegExp, string])[] = [
  [
    /Could not resolve host/i,
    "This computer cannot find the host. Check that you are online, and the spelling of the address.",
  ],
  [
    /Host key verification failed/i,
    'Run "ssh -T git@github.com" in a terminal, and check the fingerprint it shows against the ones that GitHub lists in its documentation before you answer yes.',
  ],
  [
    /Permission denied \(publickey/i,
    "The host does not know an SSH key of this computer. Add one at https://github.com/settings/keys, or use HTTPS.",
  ],
  [
    /timed out|timeout|Connection refused|Failed to connect|Couldn't connect/i,
    "Something stops the connection, such as a firewall, a VPN or a proxy. Try another network, or another git mode.",
  ],
  [
    /certificate|SSL/i,
    "The connection is not trusted. Check the date and time of this computer, and whether a proxy or security software is in between.",
  ],
  [
    /Authentication failed|Invalid username|error: 403/i,
    'The sign-in that git has is refused. Run "gh auth login" in a terminal, and choose HTTPS.',
  ],
  [
    /not found|could not read Username|does not exist|does not appear to be a git repository/i,
    "Open the address in a browser. If nothing is there, it is wrong, or was renamed, or is private: ask its owner for the address.",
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
