/**
 * Signing a file and checking a copy of it, for the second picture on the
 * entry page. Both use the tools' own code. No React and no DOM.
 */
import { readItem, writeItem } from "../src/item.ts";
import type { Identity } from "../src/keys.ts";

const encode = (text: string) => new TextEncoder().encode(text);

export interface Signed {
  /** Everything in the file before its words: the signature, the author and the other headers. */
  readonly head: string;
  readonly signature: string;
  readonly words: string;
}

export async function sign(identity: Identity, words: string): Promise<Signed> {
  const text = new TextDecoder().decode((await writeItem(identity, { body: encode(words) })).raw);
  const head = text.slice(0, text.indexOf("\n\n") + 2);
  return { head, signature: /^sig: (.*)/.exec(head)![1]!, words };
}

/** Whether the file still checks when a copy of it arrives with these words in it. */
export async function check(signed: Signed, words: string): Promise<boolean> {
  try {
    await readItem(encode(signed.head + words));
    return true;
  } catch {
    return false;
  }
}
