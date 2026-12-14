/** Posts. */
import { ImageError } from "../image.ts";
import { formatRef } from "../ref.ts";
import { type NewImage, writeOwnPost } from "../own/items.ts";
import type { Signed } from "../views.ts";
import { feedOf } from "./feed.ts";
import { field, stringField, textField, titleField } from "./input.ts";
import { defineVerb, readyUser, Refused, refusing } from "./verb.ts";

/** The `images` of a post: a list of `{ data, alt }`, with the file's bytes in base64. */
function imagesField(given: unknown): NewImage[] {
  const list = field(given, "images") ?? [];
  if (!Array.isArray(list)) throw new Refused('"images" must be a list');
  return list.map((image: unknown) => {
    const data = stringField(image, "data");
    if (data === undefined) throw new Refused('an image needs "data"');
    return { bytes: new Uint8Array(Buffer.from(data, "base64")), alt: stringField(image, "alt") ?? "" };
  });
}

export const postCreate = defineVerb<{ title?: string; text: string; images: readonly NewImage[] }, Signed>({
  thing: "post",
  action: "create",
  changes: true,
  input(given) {
    const title = titleField(given) || undefined;
    const images = imagesField(given);
    return { ...(title === undefined ? {} : { title }), text: textField(given, images.length > 0), images };
  },
  async run(paths, post) {
    const { identity } = await readyUser(paths);
    const key = await refusing(writeOwnPost(paths.meDir, identity, post), ImageError);
    return { key: formatRef(key), feed: await feedOf(paths) };
  },
});
