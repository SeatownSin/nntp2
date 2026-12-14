/** The user's own posts and replies, once they are written. */
import type { Identity } from "../keys.ts";
import { formatRef } from "../ref.ts";
import { editOwnItem, removeOwnItem, removeOwnVersion } from "../own/items.ts";
import type { Feed, Signed } from "../views.ts";
import { feedOf } from "./feed.ts";
import { type OwnRef, ownRefField, textField, titleField } from "./input.ts";
import { defineVerb, type Paths, readyUser, Refused, refusing } from "./verb.ts";

/** The user's identity. Refuses a `ref` to someone else's content. */
async function ownerOf(paths: Paths, ref: OwnRef): Promise<Identity> {
  const { identity } = await readyUser(paths);
  if (ref.author !== undefined && ref.author !== identity.publicKey) {
    throw new Refused(`that is ${ref.author}'s content. You can change only your own.`);
  }
  return identity;
}

/** Without a title it stays as it was, and an empty one removes it. */
export const itemEdit = defineVerb<{ ref: OwnRef; title?: string; text: string }, Signed>({
  thing: "item",
  action: "edit",
  changes: true,
  input(given) {
    const title = titleField(given);
    return { ref: ownRefField(given), ...(title === undefined ? {} : { title }), text: textField(given) };
  },
  async run(paths, { ref, title, text }) {
    const identity = await ownerOf(paths, ref);
    const change = {
      ...(title === undefined ? {} : { title: title === "" ? null : title }),
      body: new TextEncoder().encode(text),
    };
    const key = await refusing(editOwnItem(paths.meDir, identity, ref.id, change));
    return { key: formatRef(key), feed: await feedOf(paths) };
  },
});

/** With a version in `ref`, removes that version. Without one, removes them all. */
export const itemRemove = defineVerb<{ ref: OwnRef }, Feed>({
  thing: "item",
  action: "remove",
  changes: true,
  input: (given) => ({ ref: ownRefField(given) }),
  async run(paths, { ref }) {
    const { publicKey } = await ownerOf(paths, ref);
    const { id, version } = ref;
    const found =
      version === undefined
        ? await removeOwnItem(paths.meDir, publicKey, id)
        : await removeOwnVersion(paths.meDir, publicKey, id, version);
    if (!found) throw new Refused(`you have no content ${version === undefined ? id : `${id}/${version}`}`);
    return feedOf(paths);
  },
});
