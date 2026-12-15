/** The feed: what the user and their connections wrote, as threads. */
import { buildFeed, feedNames } from "../feed.ts";
import { encryptionOf } from "../seal.ts";
import { readProfiles, readTrees } from "../tree.ts";
import type { Feed } from "../views.ts";
import { nothing } from "./input.ts";
import { defineVerb, type Paths, readyUser } from "./verb.ts";

/**
 * The feed, read from the trees on disk. No network. The one thing kept, in
 * memory, is what was sealed in each private item: see `openContent`.
 */
export async function feedOf(paths: Paths): Promise<Feed> {
  const { identity, profile } = await readyUser(paths);
  const { publicKey, connections } = profile;
  const encryption = await encryptionOf(identity);
  const items = await readTrees(paths.meDir, publicKey, paths.connectionsDir, connections, encryption);
  const profiles = await readProfiles(paths.connectionsDir, connections);
  const encryptKeys = new Map(
    [...profiles].flatMap(([key, { encryptKey }]) => (encryptKey === undefined ? [] : [[key, encryptKey] as const])),
  );
  return buildFeed(items, publicKey, feedNames(profile), encryptKeys);
}

export const feedShow = defineVerb<void, Feed>({
  thing: "feed",
  action: "show",
  changes: false,
  input: nothing,
  run: feedOf,
});
