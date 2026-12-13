/**
 * What a reader makes of one file, given the reader's own profile: whether
 * the signature checks, and whether the key that signed it is one of the
 * reader's connections. "Trust" in the README has the rules.
 */
import { feedNames } from "../src/feed.ts";
import { readItem } from "../src/item.ts";
import type { Bytes } from "../src/keys.ts";
import type { Profile } from "../src/profile.ts";

export type Judgement =
  /** The signature does not check. The file is treated as missing. */
  | { readonly verified: false }
  /** The signature checks. `name` is what the reader calls the key, if it is a connection. */
  | { readonly verified: true; readonly author: string; readonly name?: string };

export async function judge(raw: Bytes, reader: Profile | undefined): Promise<Judgement> {
  try {
    const author = (await readItem(raw)).key.author;
    const name = reader === undefined ? undefined : feedNames(reader).get(author);
    return { verified: true, author, ...(name === undefined ? {} : { name }) };
  } catch {
    return { verified: false };
  }
}
