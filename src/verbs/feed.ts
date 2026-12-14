/** The feed: what the user and their connections wrote, as threads. */
import { buildFeed, feedNames } from "../feed.ts";
import { readTrees } from "../tree.ts";
import type { Feed } from "../views.ts";
import { nothing } from "./input.ts";
import { defineVerb, type Paths, readyUser } from "./verb.ts";

/** The feed, read from the trees on disk. No network, and no cache. */
export async function feedOf(paths: Paths): Promise<Feed> {
  const { profile } = await readyUser(paths);
  const items = await readTrees(paths.meDir, profile.publicKey, paths.connectionsDir, profile.connections);
  return buildFeed(items, profile.publicKey, feedNames(profile));
}

export const feedShow = defineVerb<void, Feed>({
  thing: "feed",
  action: "show",
  changes: false,
  input: nothing,
  run: feedOf,
});
