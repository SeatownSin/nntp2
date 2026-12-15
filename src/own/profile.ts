/**
 * The user's own profile: reading it, changing it, and its connections.
 * Takes every path as an argument. See `src/config.ts` for where they are.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { isMissing } from "../files.ts";
import type { Identity } from "../keys.ts";
import { type Connection, HANDLE, type NewProfile, type Profile, readProfile, writeProfile } from "../profile.ts";
import { encryptionOf } from "../seal.ts";
import { NewerFormat, now } from "../signed.ts";
import { keepOwnBytes } from "./bytes.ts";

/** Where a user's profile is, inside their content repository. */
export function profilePath(repo: string, publicKey: string): string {
  return path.join(repo, publicKey, "profile.txt");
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

/**
 * Signs a profile and writes it into the content repository, always with the
 * user's encryption key, so that others can write to them. Returns its path.
 */
export async function writeOwnProfile(meDir: string, identity: Identity, profile: NewProfile): Promise<string> {
  await keepOwnBytes(meDir, identity.publicKey);
  const file = profilePath(meDir, identity.publicKey);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const { encryptKey } = await encryptionOf(identity);
  await fs.writeFile(file, await writeProfile(identity, { ...profile, encryptKey }));
  return file;
}

/**
 * Signs the user's profile again, with what `change` gives in place of those
 * parts of it and a new `updated` time. Everything else in it stays, so a
 * part added to the format later is kept without a change here. `change` gets
 * undefined when there is no profile, and throws to leave things as they are.
 */
async function changeProfile(
  meDir: string,
  identity: Identity,
  change: (current: Profile | undefined) => NewProfile,
): Promise<string> {
  await keepOwnBytes(meDir, identity.publicKey);
  const current = await readOwnProfile(meDir, identity.publicKey);
  return writeOwnProfile(meDir, identity, { ...current, updated: now(), ...change(current) });
}

/** The connections in a profile. Throws if there is no profile. */
function connectionsIn(current: Profile | undefined): readonly Connection[] {
  if (current === undefined) throw new Error(`you have no profile yet. Run "nntp2 identity set --handle <h>" first.`);
  return current.connections;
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
  const { handle, bio } = change;
  if (handle !== undefined && !HANDLE.test(handle)) {
    throw new Error("a handle is 1 to 64 letters, digits, '.', '_' or '-', and does not start with a dot");
  }
  return changeProfile(meDir, identity, () => ({
    ...(handle === undefined ? {} : { handle }),
    ...(bio === undefined ? {} : { bio }),
  }));
}

/**
 * Adds a `connection` line to the user's profile, keeping everything else in
 * it, and signs it with a new `updated` time. Throws if there is no profile,
 * or if the profile already has a connection to that public key.
 */
export async function addOwnConnection(meDir: string, identity: Identity, connection: Connection): Promise<Profile> {
  await changeProfile(meDir, identity, (current) => {
    const connections = connectionsIn(current);
    if (connections.some((c) => c.publicKey === connection.publicKey)) {
      throw new Error(`you already have a connection to ${connection.publicKey}`);
    }
    return { connections: [...connections, connection] };
  });
  return (await readOwnProfile(meDir, identity.publicKey))!;
}

/**
 * Takes the `connection` line for `publicKey` out of the user's profile,
 * keeping everything else in it, and signs it with a new `updated` time.
 * Throws if there is no profile or no such line. Returns the new profile.
 */
export async function removeOwnConnection(meDir: string, identity: Identity, publicKey: string): Promise<Profile> {
  await changeProfile(meDir, identity, (current) => {
    const connections = connectionsIn(current);
    const rest = connections.filter((c) => c.publicKey !== publicKey);
    if (rest.length === connections.length) throw new Error(`you have no connection to ${publicKey}`);
    return { connections: rest };
  });
  return (await readOwnProfile(meDir, identity.publicKey))!;
}
