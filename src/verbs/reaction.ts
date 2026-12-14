/** Reactions: one emoji on one piece of content. */
import { isEmoji } from "../item.ts";
import { formatRef, type Ref } from "../ref.ts";
import { react, unreact } from "../own/items.ts";
import type { Reacted, Unreacted } from "../views.ts";
import { feedOf } from "./feed.ts";
import { refField, stringField } from "./input.ts";
import { defineVerb, readyUser, Refused } from "./verb.ts";

interface Reaction {
  readonly ref: Ref;
  readonly emoji: string;
}

function input(given: unknown): Reaction {
  const ref = refField(given);
  const emoji = stringField(given, "emoji");
  if (emoji === undefined || !isEmoji(emoji)) throw new Refused('"emoji" must be one emoji');
  return { ref, emoji };
}

export const reactionCreate = defineVerb<Reaction, Reacted>({
  thing: "reaction",
  action: "create",
  changes: true,
  input,
  async run(paths, { ref, emoji }) {
    const { identity } = await readyUser(paths);
    const key = await react(paths.meDir, identity, ref, emoji);
    return { ...(key === undefined ? {} : { key: formatRef(key) }), feed: await feedOf(paths) };
  },
});

export const reactionRemove = defineVerb<Reaction, Unreacted>({
  thing: "reaction",
  action: "remove",
  changes: true,
  input,
  async run(paths, { ref, emoji }) {
    const { identity } = await readyUser(paths);
    const removed = await unreact(paths.meDir, identity, ref, emoji);
    return { ...(await feedOf(paths)), removed };
  },
});
