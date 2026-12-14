/** Replies. */
import { formatRef, type Ref } from "../ref.ts";
import { writeOwnItem } from "../own/items.ts";
import type { Signed } from "../views.ts";
import { feedOf } from "./feed.ts";
import { refField, textField } from "./input.ts";
import { defineVerb, readyUser } from "./verb.ts";

export const replyCreate = defineVerb<{ ref: Ref; text: string }, Signed>({
  thing: "reply",
  action: "create",
  changes: true,
  input: (given) => ({ ref: refField(given), text: textField(given) }),
  async run(paths, { ref, text }) {
    const { identity } = await readyUser(paths);
    const key = await writeOwnItem(paths.meDir, identity, { refs: [ref], body: new TextEncoder().encode(text) });
    return { key: formatRef(key), feed: await feedOf(paths) };
  },
});
