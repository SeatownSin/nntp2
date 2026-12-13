/**
 * A small world of people for the guide on the site. It stands in for git
 * and the disk: each person has a tree, the copy of it they have published,
 * and a copy of each connection. Everything else is the real format code, so
 * every file here is really signed and verified, and each feed is built by
 * `buildFeed`. No React and no DOM, so `npm test` runs it.
 */
import { buildFeed, type Feed, feedNames } from "../src/feed.ts";
import { type Item, type ItemKey, REACTION_TYPE, readItem, writeItem } from "../src/item.ts";
import { type Bytes, type Identity, newIdentity } from "../src/keys.ts";
import { type Connection, type Profile, readProfile, writeProfile } from "../src/profile.ts";

/** Files by their path in a content repository, such as `<public key>/profile.txt`. */
type Files = Map<string, Bytes>;

export interface Person {
  readonly handle: string;
  readonly identity: Identity;
  /** Their content repository as it is on their own machine. */
  tree: Files;
  /** What their repository serves: the tree as it was when they last published. */
  published: Files;
  /** Their copy of each connection's repository, by the connection's public key. */
  copies: Map<string, Files>;
}

/** The file a step wrote last, to show what a signed file looks like. */
export interface Written {
  readonly by: string;
  readonly path: string;
  readonly text: string;
}

export interface World {
  readonly people: Person[];
  /** The time the next action claims, in milliseconds. Each action adds a minute. */
  clock: number;
  last?: Written;
}

/** What the guide shows for one person. */
export interface PersonView {
  readonly handle: string;
  readonly publicKey: string;
  /** Each connection, by what this person calls them. */
  readonly connections: readonly string[];
  readonly feed: Feed;
  /** How many files differ from what they have published. */
  readonly unpublished: number;
}

const encode = (text: string): Bytes => new TextEncoder().encode(text);
const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/** Where a person publishes. The name follows the convention in the format. */
export function locationOf(handle: string): string {
  return `git@github.com:${handle}/${handle}-nntp2.git`;
}

/** Makes a key pair for each handle. Keep them to play the same people again. */
export function newIdentities(handles: readonly string[]): Promise<Identity[]> {
  return Promise.all(handles.map(() => newIdentity()));
}

/** A world where each person has a key pair and nothing else. */
export function newWorld(handles: readonly string[], identities: readonly Identity[], start: number): World {
  const people = handles.map((handle, i) => ({
    handle,
    identity: identities[i]!,
    tree: new Map<string, Bytes>(),
    published: new Map<string, Bytes>(),
    copies: new Map<string, Files>(),
  }));
  return { people, clock: start };
}

export function person(world: World, handle: string): Person {
  const found = world.people.find((p) => p.handle === handle);
  if (found === undefined) throw new Error(`nobody is called ${handle}`);
  return found;
}

/** The time the next action claims, as the format writes it. */
function tick(world: World): string {
  world.clock += 60_000;
  return new Date(world.clock).toISOString().replace(/\.\d+Z$/, "Z");
}

function wrote(world: World, p: Person, path: string, raw: Bytes): void {
  p.tree.set(path, raw);
  world.last = { by: p.handle, path, text: decode(raw) };
}

const profilePath = (p: Person): string => `${p.identity.publicKey}/profile.txt`;
const itemPath = (key: ItemKey): string => `${key.author}/${key.id}/${key.version}.txt`;

/** The person's own profile, read and verified from their tree. */
async function ownProfile(p: Person): Promise<Profile> {
  const raw = p.tree.get(profilePath(p));
  if (raw === undefined) throw new Error(`${p.handle} has no profile yet`);
  return readProfile(raw, p.identity.publicKey);
}

/** Signs the person's profile with these connections. */
async function saveProfile(world: World, p: Person, connections: readonly Connection[]): Promise<void> {
  const raw = await writeProfile(p.identity, { handle: p.handle, updated: tick(world), connections });
  wrote(world, p, profilePath(p), raw);
}

/** Signs a first profile, with a handle and no connections. */
export function createProfile(world: World, handle: string): Promise<void> {
  return saveProfile(world, person(world, handle), []);
}

async function sign(world: World, p: Person, item: Parameters<typeof writeItem>[1]): Promise<ItemKey> {
  const { raw, key } = await writeItem(p.identity, { ...item, created: tick(world) });
  wrote(world, p, itemPath(key), raw);
  return key;
}

/** Signs a post. An empty title means no title. */
export function post(world: World, handle: string, title: string, text: string): Promise<ItemKey> {
  return sign(world, person(world, handle), { ...(title === "" ? {} : { title }), body: encode(text) });
}

/** A reply names the version it answers, as the app's replies do. */
export function reply(world: World, handle: string, to: ItemKey, text: string): Promise<ItemKey> {
  return sign(world, person(world, handle), { refs: [to], body: encode(text) });
}

/** A reaction names the content, whatever its version. */
export function react(world: World, handle: string, to: ItemKey, emoji: string): Promise<ItemKey> {
  const ref = { author: to.author, id: to.id };
  return sign(world, person(world, handle), { type: REACTION_TYPE, refs: [ref], body: encode(emoji) });
}

/** The person's own items, read and verified from their tree. */
async function ownItems(p: Person): Promise<Item[]> {
  return itemsIn(p.tree, p.identity.publicKey);
}

/** Signs the next version of the person's own content, keeping its title and refs. */
export async function edit(world: World, handle: string, id: string, text: string): Promise<ItemKey> {
  const p = person(world, handle);
  const versions = (await ownItems(p)).filter((item) => item.key.id === id);
  if (versions.length === 0) throw new Error(`${handle} has no content ${id}`);
  const latest = versions.reduce((a, b) => (b.key.version > a.key.version ? b : a));
  return sign(world, p, {
    id,
    version: latest.key.version + 1,
    type: latest.type,
    refs: latest.refs,
    ...(latest.title === undefined ? {} : { title: latest.title }),
    body: encode(text),
  });
}

/** Deletes every version of the person's own content from their tree. */
export function remove(world: World, handle: string, id: string): void {
  const p = person(world, handle);
  const prefix = `${p.identity.publicKey}/${id}/`;
  for (const path of [...p.tree.keys()]) if (path.startsWith(prefix)) p.tree.delete(path);
}

/** Makes the person's repository serve their tree as it is now. */
export function publish(world: World, handle: string): void {
  const p = person(world, handle);
  p.published = new Map(p.tree);
}

/**
 * Adds a `pull` connection from one person to another, with the handle the
 * other's published profile gives, and copies what the other has published.
 */
export async function connect(world: World, handle: string, to: string, alias?: string): Promise<void> {
  const p = person(world, handle);
  const other = person(world, to);
  const theirs = other.published.get(profilePath(other));
  if (theirs === undefined) throw new Error(`${to} has not published a profile`);
  const profile = await readProfile(theirs, other.identity.publicKey);
  const connection: Connection = {
    publicKey: profile.publicKey,
    type: "pull",
    location: locationOf(other.handle),
    ...(profile.handle === undefined ? {} : { handle: profile.handle }),
    ...(alias === undefined ? {} : { alias }),
    others: [],
  };
  await saveProfile(world, p, [...(await ownProfile(p)).connections, connection]);
  p.copies.set(other.identity.publicKey, new Map(other.published));
}

/** Brings the person's copy of each connection up to what that connection publishes now. */
export async function fetchAll(world: World, handle: string): Promise<void> {
  const p = person(world, handle);
  for (const connection of (await ownProfile(p)).connections) {
    const other = world.people.find((q) => q.identity.publicKey === connection.publicKey);
    if (other !== undefined) p.copies.set(connection.publicKey, new Map(other.published));
  }
}

/**
 * The items in one user's tree that verify. A file that fails is left out,
 * as "Reading other people's content" in the content skill says.
 */
async function itemsIn(files: Files, publicKey: string): Promise<Item[]> {
  const items: Item[] = [];
  for (const [path, raw] of files) {
    const match = /^([0-9a-f]{64})\/([0-9a-f]{32})\/([1-9][0-9]*)\.txt$/.exec(path);
    if (match === null || match[1] !== publicKey) continue;
    try {
      items.push(await readItem(raw, { author: publicKey, id: match[2]!, version: Number(match[3]) }));
    } catch {
      // Treated as missing.
    }
  }
  return items;
}

/** What one person sees: their own tree and their copies of their connections. */
export async function viewOf(world: World, handle: string): Promise<PersonView> {
  const p = person(world, handle);
  const me = p.identity.publicKey;
  const raw = p.tree.get(profilePath(p));
  const profile = raw === undefined ? undefined : await readProfile(raw, me);
  const names = profile === undefined ? new Map<string, string>() : feedNames(profile);
  const items = await ownItems(p);
  for (const connection of profile?.connections ?? []) {
    const copy = p.copies.get(connection.publicKey);
    if (copy !== undefined) items.push(...(await itemsIn(copy, connection.publicKey)));
  }
  return {
    handle: p.handle,
    publicKey: me,
    connections: (profile?.connections ?? []).map((c) => names.get(c.publicKey) ?? c.publicKey.slice(0, 8)),
    feed: buildFeed(items, me, names),
    unpublished: unpublished(p),
  };
}

/** How many files are new, changed or removed since the person last published. */
function unpublished(p: Person): number {
  let count = 0;
  for (const [path, raw] of p.tree) {
    const was = p.published.get(path);
    if (was === undefined || decode(was) !== decode(raw)) count++;
  }
  for (const path of p.published.keys()) if (!p.tree.has(path)) count++;
  return count;
}

/** The items one person has published, read and verified. */
export function publishedItems(world: World, handle: string): Promise<Item[]> {
  const p = person(world, handle);
  return itemsIn(p.published, p.identity.publicKey);
}

/**
 * The feed a reader builds for one person from their own published content
 * and that of the people named, whoever is in their profile. Each person is
 * shown by their handle.
 */
export async function feedFrom(world: World, handle: string, pulling: readonly string[]): Promise<Feed> {
  const me = person(world, handle).identity.publicKey;
  const names = new Map<string, string>();
  const items: Item[] = [];
  for (const who of [handle, ...pulling.filter((other) => other !== handle)]) {
    names.set(person(world, who).identity.publicKey, who);
    items.push(...(await publishedItems(world, who)));
  }
  return buildFeed(items, me, names);
}
