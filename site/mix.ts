/**
 * The picture at the top of the entry page: three people's repositories, and
 * the feed a reader makes by interleaving them. This file fills the
 * repositories and says what each file in one is. No React and no DOM.
 */
import { isReaction, type Item, type ItemKey, reactionEmoji } from "../src/item.ts";
import type { Identity } from "../src/keys.ts";
import * as sim from "./sim.ts";
import { HANDLES } from "./steps.ts";

const [ME, BRIAN, PHIL] = HANDLES;

/** Three repositories with a few files each, some of which answer files in another. */
export async function newMix(identities: readonly Identity[], start: number): Promise<sim.World> {
  const world = sim.newWorld(HANDLES, identities, start);
  const say = async (handle: string, act: () => Promise<ItemKey>): Promise<ItemKey> => {
    const key = await act();
    sim.publish(world, handle);
    return key;
  };
  for (const handle of HANDLES) {
    await sim.createProfile(world, handle);
    sim.publish(world, handle);
  }
  const hello = await say(PHIL, () => sim.post(world, PHIL, "Hello", "Is anyone out there?"));
  await say(BRIAN, () => sim.reply(world, BRIAN, hello, "I am. Welcome!"));
  await say(BRIAN, () => sim.react(world, BRIAN, hello, "👍"));
  await say(BRIAN, () => sim.post(world, BRIAN, "No server", "Every post here is a file its author hosts."));
  const mine = await say(ME, () => sim.post(world, ME, "My first post", "This file is in my own repository."));
  await say(PHIL, () => sim.reply(world, PHIL, mine, "And this reply is in mine."));
  return world;
}

/** One file in a repository, as the picture shows it. */
export interface FileView {
  /** `<public key>/<contentid>` of the content this file is a version of. */
  readonly content: string;
  readonly kind: "post" | "reply" | "reaction";
  /** A few words of what it says. */
  readonly label: string;
  /** For a reply or a reaction: whose content it answers, and which. */
  readonly about?: { readonly handle: string; readonly content: string };
}

const contentOf = (ref: { author: string; id: string }): string => `${ref.author}/${ref.id}`;

/** What one item is, for the list of files in its author's repository. */
export function describe(world: sim.World, item: Item): FileView {
  const ref = item.refs[0];
  const target = ref === undefined ? undefined : world.people.find((p) => p.identity.publicKey === ref.author);
  const about = ref === undefined ? undefined : { handle: target?.handle ?? ref.author.slice(0, 8), content: contentOf(ref) };
  const content = contentOf(item.key);
  if (isReaction(item)) return { content, kind: "reaction", label: reactionEmoji(item), ...(about && { about }) };
  const text = new TextDecoder().decode(item.body);
  const label = item.title ?? (text.length > 32 ? `${text.slice(0, 32)}…` : text);
  return { content, kind: about === undefined ? "post" : "reply", label, ...(about && { about }) };
}

/** The files one person has published, oldest first, each as its latest version. */
export async function filesOf(world: sim.World, handle: string): Promise<FileView[]> {
  const latest = new Map<string, Item>();
  for (const item of await sim.publishedItems(world, handle)) {
    const seen = latest.get(item.key.id);
    if (seen === undefined || item.key.version > seen.key.version) latest.set(item.key.id, item);
  }
  return [...latest.values()]
    .sort((a, b) => Date.parse(a.created) - Date.parse(b.created))
    .map((item) => describe(world, item));
}

/** Writes and publishes a post, or a reply when `to` names content, as one person. */
export async function write(world: sim.World, handle: string, text: string, to?: string): Promise<void> {
  if (to === undefined) {
    await sim.post(world, handle, "", text);
  } else {
    const [author, id] = to.split("/") as [string, string];
    await sim.reply(world, handle, { author, id, version: 1 }, text);
  }
  sim.publish(world, handle);
}
