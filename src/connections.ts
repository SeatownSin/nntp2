/**
 * Your connections, as local copies of their repositories in the connections
 * directory. The directory is a cache of your profile's connections: anything
 * else in it is deleted. This reads the copies and fetches them, and never
 * writes in them any other way. Every problem with one connection becomes a warning on
 * that connection, so one bad repository never stops the rest from showing.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { clone, isRepository, peek, remoteUrl, update } from "./git.ts";
import { readWho } from "./githubaddress.ts";
import { contentRepositories } from "./github.ts";
import { type Identity, PUBLIC_KEY } from "./keys.ts";
import { type Connection, dirName, HANDLE, type Profile, readProfile } from "./profile.ts";
import { addOwnConnection, keepOwnBytes, profilePath, readOwnProfile, removeOwnConnection } from "./store.ts";
import { readTree } from "./tree.ts";
import type {
  ConnectionView,
  Connections,
  Disconnected,
  Found,
  FoundConnections,
  GitMode,
  Problem,
  VerifiedConnection,
} from "./views.ts";

export type { ConnectionView, Connections };
export { dirName };

/** Every connection, and every stray, as they are on disk. No network. */
export async function listConnections(dir: string, connections: readonly Connection[]): Promise<Connections> {
  const claimed = new Map<string, Connection>();
  const views: ConnectionView[] = [];
  for (const c of connections) {
    const name = dirName(c);
    const owner = claimed.get(name);
    if (owner !== undefined) {
      views.push({
        dir: name,
        connection: c,
        cloned: false,
        warnings: [`shares the folder ${name} with ${owner.publicKey.slice(0, 8)}…: give one of them an alias`],
      });
      continue;
    }
    claimed.set(name, c);
    views.push(await view(path.join(dir, name), name, c));
  }
  const strays = (await entries(dir)).filter((e) => !claimed.has(e));
  return { connections: views, strays };
}

/**
 * Copies each connection that has no copy yet and fetches every other one,
 * then lists them. A connection that cannot be reached keeps its last copy
 * and gets a warning. Deletes every stray. With `branch`, reads that branch
 * of each repository that has it. `mode` says what to try first on GitHub.
 */
export async function refreshConnections(
  dir: string,
  connections: readonly Connection[],
  branch?: string,
  mode: GitMode = "https",
): Promise<Connections> {
  await fs.mkdir(dir, { recursive: true });
  // Without case, because on some disks `Phil` and `phil` are one folder.
  const names = new Set(connections.map((c) => dirName(c).toLowerCase()));
  for (const stray of (await entries(dir)).filter((e) => !names.has(e.toLowerCase()))) {
    // One that cannot be deleted is still listed as a stray.
    await fs.rm(path.join(dir, stray), { recursive: true, force: true }).catch(() => undefined);
  }
  const problems = new Map<string, string>();
  const seen = new Set<string>();
  await Promise.all(
    connections.map(async (c) => {
      const name = dirName(c);
      if (seen.has(name)) return;
      seen.add(name);
      const copy = path.join(dir, name);
      const before = await lastFetch(copy);
      try {
        if (isRepository(copy)) await update(copy, branch, mode);
        else {
          await fs.rm(copy, { recursive: true, force: true });
          await clone(c.location, copy, branch, mode);
        }
      } catch (e) {
        problems.set(c.publicKey, `could not fetch: ${e instanceof Error ? e.message : String(e)}`);
        // Git empties the file when a fetch fails too, and the copy is as old as it was.
        if (before !== undefined) {
          const time = new Date(before);
          await fs.utimes(path.join(copy, ".git", "FETCH_HEAD"), time, time).catch(() => undefined);
        }
      }
    }),
  );
  const listed = await listConnections(dir, connections);
  return {
    ...listed,
    connections: listed.connections.map((v) => {
      const problem = problems.get(v.connection.publicKey);
      return problem === undefined ? v : { ...v, unreachable: true, warnings: [problem, ...v.warnings] };
    }),
  };
}

/** A connection that was refused. The message says why, and what to do. */
export class ConnectError extends Error {}

export interface ConnectRequest {
  /** Where they publish: a git URL. */
  readonly location: string;
  /** A name of your own for them. One that is the same as their handle is not recorded. */
  readonly alias?: string;
  /** The public key they gave you. When given, their profile must match it. */
  readonly key?: string;
  /** What to try first on GitHub. */
  readonly git?: GitMode;
}

/** The one profile of a content repository. Refuses a repository with none, or with several. */
function onlyProfile(found: ReadonlyMap<string, Profile>): Profile {
  if (found.size === 0) {
    throw new ConnectError("this repository has no profile yet. Ask its owner to publish one, then try again.");
  }
  if (found.size > 1) {
    throw new ConnectError(
      `this repository has profiles for ${found.size} public keys, and a content repository holds one user: ${[...found.keys()].join(", ")}`,
    );
  }
  return [...found.values()][0]!;
}

/** Why the user whose profile is `own` cannot add `publicKey`, or undefined when they can. */
function whyNot(own: Profile, publicKey: string): string | undefined {
  if (publicKey === own.publicKey) return "this is your own repository";
  const existing = own.connections.find((c) => c.publicKey === publicKey);
  return existing && `you already have a connection to ${publicKey}, called ${dirName(existing)}`;
}

/** Reads the one profile at `location`, and checks it, without keeping a copy of the repository. */
export async function profileAt(location: string, branch?: string, mode: GitMode = "https"): Promise<Profile> {
  let files;
  try {
    const wanted = (name: string) => (PUBLIC_KEY.test(name) ? `${name}/profile.txt` : undefined);
    files = await peek(location, wanted, branch, mode);
  } catch (e) {
    throw new ConnectError(`could not read ${location}: ${e instanceof Error ? e.message : String(e)}`);
  }
  const found = new Map<string, Profile>();
  for (const [publicKey, raw] of files) {
    const profile = await readProfile(raw, publicKey).catch(() => undefined);
    if (profile !== undefined) found.set(publicKey, profile);
  }
  return onlyProfile(found);
}

/** The most repositories of one account to read the profiles in. Each is a request or more. */
const MOST_FOUND = 12;

/**
 * Finds whom `who` may mean: the one at an address, or everyone whose content
 * repository is in an account on GitHub. Reads each profile, and says why one
 * cannot be added. Keeps and changes nothing.
 */
export async function findConnections(
  own: Profile,
  who: string,
  branch?: string,
  mode: GitMode = "https",
): Promise<FoundConnections> {
  const read = readWho(who);
  if (read === undefined) {
    throw new ConnectError("give a GitHub username, or the address of their repository");
  }
  let locations: readonly string[];
  if ("account" in read) {
    const listed = await contentRepositories(read.account, mode);
    if (listed === undefined) throw new ConnectError(`GitHub has no account called ${read.account}`);
    locations = listed.slice(0, MOST_FOUND);
  } else locations = [read.location];
  const found = await Promise.all(
    locations.map(async (location): Promise<Found> => {
      try {
        const { publicKey, handle } = await profileAt(location, branch, mode);
        const problem = whyNot(own, publicKey);
        return {
          location,
          publicKey,
          ...(handle === undefined ? {} : { handle }),
          ...(problem === undefined ? {} : { problem }),
        };
      } catch (e) {
        return { location, problem: e instanceof Error ? e.message : String(e) };
      }
    }),
  );
  return { ...("account" in read ? { account: read.account } : {}), found };
}

/**
 * Adds a connection: copies the repository at `location`, reads the one
 * profile in it, adds a `connection` line for that public key to the user's
 * profile, and gives the copy its name. The copy is made under a dot name,
 * which is never listed as a stray, and renamed only after the profile is
 * written, replacing any stray of that name. On any failure the copy is deleted and the profile is unchanged.
 */
export async function connect(
  meDir: string,
  identity: Identity,
  dir: string,
  request: ConnectRequest,
  branch?: string,
): Promise<ConnectionView> {
  const { location, alias, key, git } = request;
  if (location === "" || /\s/.test(location)) throw new ConnectError("a location is a git URL with no spaces");
  if (alias !== undefined && !HANDLE.test(alias)) {
    throw new ConnectError("an alias is 1 to 64 letters, digits, '.', '_' or '-', and does not start with a dot");
  }
  if (key !== undefined && !PUBLIC_KEY.test(key)) throw new ConnectError("a public key is 64 lowercase hex digits");
  await keepOwnBytes(meDir, identity.publicKey);
  const own = await readOwnProfile(meDir, identity.publicKey);
  if (own === undefined)
    throw new ConnectError(`you have no profile yet. Run "nntp2 identity set --handle <h>" first.`);

  await fs.mkdir(dir, { recursive: true });
  const incoming = await fs.mkdtemp(path.join(dir, ".incoming-"));
  try {
    try {
      await clone(location, incoming, branch, git ?? "https");
    } catch (e) {
      throw new ConnectError(`could not copy ${location}: ${e instanceof Error ? e.message : String(e)}`);
    }
    const profile = onlyProfile(await profilesIn(incoming));
    const publicKey = profile.publicKey;
    if (key !== undefined && key !== publicKey) {
      throw new ConnectError(`the profile there is for ${publicKey}, not the public key you gave, ${key}`);
    }
    const refusal = whyNot(own, publicKey);
    if (refusal !== undefined) throw new ConnectError(refusal);

    const connection: Connection = {
      publicKey,
      type: "pull",
      location,
      ...(profile.handle === undefined ? {} : { handle: profile.handle }),
      ...(alias === undefined || alias === profile.handle ? {} : { alias }),
      others: [],
    };
    const name = dirName(connection);
    const taken = own.connections.some((c) => dirName(c).toLowerCase() === name.toLowerCase());
    if (taken) {
      throw new ConnectError(
        `another connection is already called ${name}. Give this one an alias, which is a display name of your own.`,
      );
    }

    const updated = await addOwnConnection(meDir, identity, connection);
    try {
      await fs.rm(path.join(dir, name), { recursive: true, force: true });
      await fs.rename(incoming, path.join(dir, name));
    } catch {
      // The connection is in the profile; it shows as not fetched, and "Fetch" copies it.
    }
    const listed = await listConnections(dir, updated.connections);
    return listed.connections.find((v) => v.connection.publicKey === publicKey)!;
  } finally {
    await fs.rm(incoming, { recursive: true, force: true });
  }
}

/** A disconnect that was refused. The message says why, and what to do. */
export class DisconnectError extends Error {}

/** What to say after a disconnect. See "Published is permanent" in the content skill. */
export const DISCONNECTED =
  "Your profile listed this connection publicly while the line was there, and copies of that profile may remain.";

/** What `disconnect` did: the line it took out, and what became of the copy. */
export type Removal = { readonly connection: Connection } & Pick<
  Disconnected["removed"],
  "copyRemoved" | "copyProblem"
>;

/**
 * Removes a connection: takes its line out of the user's profile, then
 * deletes its copy, unless a connection still in the profile uses the same
 * folder. `name` is the connection's public key, or its folder's name,
 * compared without case.
 */
export async function disconnect(meDir: string, identity: Identity, dir: string, name: string): Promise<Removal> {
  await keepOwnBytes(meDir, identity.publicKey);
  const own = await readOwnProfile(meDir, identity.publicKey);
  if (own === undefined)
    throw new DisconnectError(`you have no profile yet. Run "nntp2 identity set --handle <h>" first.`);
  const byKey = own.connections.filter((c) => c.publicKey === name);
  const matches =
    byKey.length > 0 ? byKey : own.connections.filter((c) => dirName(c).toLowerCase() === name.toLowerCase());
  if (matches.length === 0) throw new DisconnectError(`you have no connection called ${name}`);
  if (matches.length > 1) {
    throw new DisconnectError(
      `${matches.length} connections are called ${name}. Give the public key of the one to remove.`,
    );
  }
  const connection = matches[0]!;
  const updated = await removeOwnConnection(meDir, identity, connection.publicKey);
  const folder = dirName(connection);
  const shared = updated.connections.some((c) => dirName(c).toLowerCase() === folder.toLowerCase());
  const copy = path.join(dir, folder);
  if (shared || !(await exists(copy))) return { connection, copyRemoved: false };
  try {
    await fs.rm(copy, { recursive: true, force: true });
    return { connection, copyRemoved: true };
  } catch (e) {
    return { connection, copyRemoved: false, copyProblem: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Verifies every file in each connection's tree in its copy. Reads only from
 * disk. Never throws for one connection's problem.
 */
export async function verifyConnections(
  dir: string,
  connections: readonly Connection[],
): Promise<{ connections: VerifiedConnection[]; strays: readonly string[] }> {
  const listed = await listConnections(dir, connections);
  const verified = await Promise.all(
    listed.connections.map(async (view): Promise<VerifiedConnection> => {
      if (!view.cloned) return { view, items: 0, problems: [] };
      const tree = await readTreeSafely(path.join(dir, view.dir), view.connection.publicKey);
      return {
        view,
        items: tree.items,
        problems: tree.problems.map((p) => ({ path: `${view.dir}/${p.path}`, reason: p.reason })),
      };
    }),
  );
  return { connections: verified, strays: listed.strays };
}

/** The number of items that verify in one tree, and its problems. Never throws. */
async function readTreeSafely(repo: string, publicKey: string): Promise<{ items: number; problems: Problem[] }> {
  try {
    const tree = await readTree(repo, publicKey, { checkFiles: true });
    return { items: tree.items.length, problems: tree.problems };
  } catch (e) {
    return { items: 0, problems: [{ path: publicKey, reason: e instanceof Error ? e.message : String(e) }] };
  }
}

/** The names in the connections directory, leaving out dotfiles such as `.gitkeep`. */
async function entries(dir: string): Promise<string[]> {
  try {
    return (await fs.readdir(dir)).filter((e) => !e.startsWith(".")).sort();
  } catch {
    return [];
  }
}

/** Builds the view of one connection. Never throws. */
async function view(copy: string, name: string, c: Connection): Promise<ConnectionView> {
  if (!(await exists(copy)) || !isRepository(copy)) {
    return { dir: name, connection: c, cloned: false, warnings: ["not fetched yet"] };
  }
  const warnings: string[] = [];
  const remote = remoteUrl(copy);
  if (remote !== undefined && remote !== c.location) {
    warnings.push(`the copy fetches from ${remote}, but your connection says ${c.location}`);
  }
  const found = await profilesIn(copy);
  const profile = found.get(c.publicKey);
  const others = [...found.keys()].filter((k) => k !== c.publicKey);
  if (profile === undefined) {
    warnings.push(
      others.length > 0
        ? `no profile for this public key, but the repository has one for ${others.join(", ")}`
        : "no valid profile published",
    );
  } else if (others.length > 0) {
    warnings.push(`the repository also has profiles for ${others.join(", ")}`);
  }
  const { problems } = await readTreeSafely(copy, c.publicKey);
  if (problems.length > 0) {
    const n = problems.length;
    warnings.push(
      `${n} file${n === 1 ? "" : "s"} in their tree fail${n === 1 ? "s" : ""} verification. Run "nntp2 repository verify" to see them.`,
    );
  }
  const fetchedAt = await lastFetch(copy);
  return {
    dir: name,
    connection: c,
    cloned: true,
    ...(fetchedAt === undefined ? {} : { fetchedAt }),
    ...(profile === undefined ? {} : { profile }),
    warnings,
  };
}

/** The valid profiles in a copy, by public key. One that fails verification is left out. */
async function profilesIn(copy: string): Promise<Map<string, Profile>> {
  const found = new Map<string, Profile>();
  let names: string[];
  try {
    names = await fs.readdir(copy);
  } catch {
    return found;
  }
  for (const name of names) {
    if (!PUBLIC_KEY.test(name)) continue;
    try {
      const raw = new Uint8Array(await fs.readFile(profilePath(copy, name)));
      found.set(name, await readProfile(raw, name));
    } catch {
      // Missing or invalid: leave it out.
    }
  }
  return found;
}

/** When git last fetched the copy, or when it was cloned if never since. */
async function lastFetch(copy: string): Promise<string | undefined> {
  for (const file of [path.join(copy, ".git", "FETCH_HEAD"), path.join(copy, ".git")]) {
    try {
      return (await fs.stat(file)).mtime.toISOString();
    } catch {
      // Try the next.
    }
  }
  return undefined;
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.lstat(file);
    return true;
  } catch {
    return false;
  }
}
