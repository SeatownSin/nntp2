/**
 * A changeset for trying an upgrade when the format has not changed.
 * `scripts/trial-format.ts` puts it after the real ones in a copy of this
 * checkout. It is never part of the format.
 */
import type { Changeset, Content } from "../src/signed.ts";

const isText = ({ headers }: Content) => headers.some((h) => h.key === "type" && h.value.startsWith("text/"));

export const trial: Changeset = {
  what: "Every text ends with a star. This is only a trial.",
  profile: (content) => content,
  item(content) {
    if (!isText(content)) return content;
    const text = new TextDecoder().decode(content.body).trimEnd();
    return { ...content, body: new TextEncoder().encode(`${text} ★\n`) };
  },
};
