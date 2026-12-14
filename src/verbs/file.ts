/** The images that posts show. */
import { FILE_NAME } from "../image.ts";
import { type Bytes, PUBLIC_KEY } from "../keys.ts";
import { readFileOf } from "../tree.ts";
import { stringField } from "./input.ts";
import { defineVerb, NotFound, readyUser } from "./verb.ts";

/** The one verb whose result is not JSON: it gives the bytes of an image. */
export const fileGet = defineVerb<{ author: string; name: string }, Bytes>({
  thing: "file",
  action: "get",
  changes: false,
  input(given) {
    const author = stringField(given, "author") ?? "";
    const name = stringField(given, "name") ?? "";
    if (!PUBLIC_KEY.test(author) || !FILE_NAME.test(name)) {
      throw new NotFound("give the author's public key and the name of an image, as their post names it");
    }
    return { author, name };
  },
  async run(paths, { author, name }) {
    const { profile } = await readyUser(paths);
    const { meDir, connectionsDir } = paths;
    const bytes = await readFileOf(author, name, meDir, profile.publicKey, connectionsDir, profile.connections);
    if (bytes === undefined) {
      throw new NotFound(`no image ${name} by ${author}, or it fails its check, or you have no connection to them`);
    }
    return bytes;
  },
});
