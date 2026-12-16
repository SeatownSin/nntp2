/**
 * Private items: an item whose type, title, refs and text are sealed inside
 * another, which says only who wrote it and when. See "Private items" in
 * docs/format.md. `src/seal.ts` has the encryption. No Node code.
 */
import { type Bytes, type Identity, PUBLIC_KEY, toHex } from "./keys.ts";
import { type Encryption, encryptionOf, MAX_READERS, open, type Opened, partsOf, seal } from "./seal.ts";
import {
  type Content,
  FORMAT,
  formatContent,
  forward,
  type Header,
  InvalidFile,
  one,
  parseContent,
  type SignedContent,
  values,
} from "./signed.ts";

/** The `type` of an item that is sealed. */
export const PRIVATE_TYPE = "application/x-nntp2-private";

/** Whether an item is still sealed, ignoring case and parameters in its type. One that was opened has the type inside. */
export function isSealed(item: { readonly type: string }): boolean {
  return item.type.split(";")[0]!.trim().toLowerCase() === PRIVATE_TYPE;
}

/** Someone to seal an item to. */
export interface Reader {
  readonly publicKey: string;
  /** From their verified profile, and from nowhere else. */
  readonly encryptKey: string;
}

/** Who a reply, a reaction or an edit is sealed to, and who cannot be reached. */
export interface Audience {
  readonly readers: readonly Reader[];
  /** The public keys of those with no encryption key that we have. */
  readonly leftOut: readonly string[];
}

/**
 * Everyone who can read a private item, as its author says, but `me`. What
 * answers it goes to the same people, and no one else. `encryptKeyOf` gives
 * the encryption key in someone's verified profile.
 */
export function audienceOf(
  item: { readonly key: { readonly author: string }; readonly to: readonly string[] },
  me: string,
  encryptKeyOf: (publicKey: string) => string | undefined,
): Audience {
  const readers: Reader[] = [];
  const leftOut: string[] = [];
  for (const publicKey of [item.key.author, ...item.to]) {
    if (publicKey === me) continue;
    const encryptKey = encryptKeyOf(publicKey);
    if (encryptKey === undefined) leftOut.push(publicKey);
    else readers.push({ publicKey, encryptKey });
  }
  return { readers, leftOut };
}

/** What the item around the sealed one says, and the sealed one must not. */
const OUTSIDE = new Set(["author", "id", "version", "created"]);

/**
 * Seals `content` in the item `itemKey`, to its author and `readers`. Gives
 * the body of that item.
 */
export async function sealContent(
  identity: Identity,
  itemKey: string,
  readers: readonly Reader[],
  { headers, body }: Content,
): Promise<Bytes> {
  const to = readers.map((r) => r.publicKey);
  checkReaders(identity.publicKey, to);
  const { encryptKey } = await encryptionOf(identity);
  const inner = [...headers, ...to.map((value) => ({ key: "to", value }))];
  return seal(itemKey, [encryptKey, ...readers.map((r) => r.encryptKey)], innerBytes(inner, body));
}

const innerBytes = (headers: readonly Header[], body: Bytes): Bytes =>
  formatContent({ headers: [{ key: "nntp2", value: String(FORMAT) }, ...headers], body });

function checkReaders(author: string, to: readonly string[]): void {
  if (to.length >= MAX_READERS) throw new InvalidFile(`a private item has at most ${MAX_READERS - 1} "to" headers`);
  if (to.some((key) => !PUBLIC_KEY.test(key))) throw new InvalidFile('bad "to" header');
  if (to.includes(author)) throw new InvalidFile('a "to" header names the author');
  if (new Set(to).size !== to.length) throw new InvalidFile('a "to" header is given twice');
}

/** Throws `InvalidFile` unless `file` is what a sealed item looks like from outside. Needs no key. */
export function checkSealed(file: SignedContent): void {
  for (const key of ["title", "ref", "file"]) {
    if (values(file, key).length > 0) throw new InvalidFile(`a private item has a "${key}" header outside`);
  }
  partsOf(file.before.body);
}

/** What was sealed in an item. */
export interface OpenedContent extends Content {
  /** The public key of each reader but the author, as the author says. */
  readonly to: readonly string[];
  /**
   * The body of the item in the newest format, with this content sealed again
   * for exactly the same readers.
   */
  again(): Promise<Bytes>;
}

/** What opened, and what did not, for each user, by the SHA-256 of the file. In memory only: opened text is never written to disk. */
const seen = new Map<string, Map<string, Promise<OpenedContent | undefined>>>();

/**
 * What is sealed in `file`, whose bytes are `raw`, as the newest format
 * version has it. Returns undefined when the holder of `encryption` is not
 * one of its readers. Throws `InvalidFile` when they are, and it breaks a rule.
 * Remembers the answer, because it tries every slot, and the feed asks each time.
 */
export async function openContent(
  raw: Bytes,
  file: SignedContent,
  itemKey: string,
  encryption: Encryption,
): Promise<OpenedContent | undefined> {
  const mine = seen.get(encryption.encryptKey) ?? new Map<string, Promise<OpenedContent | undefined>>();
  seen.set(encryption.encryptKey, mine);
  const hash = toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", raw)));
  const found = mine.get(hash) ?? openNow(file, itemKey, encryption);
  mine.set(hash, found);
  return found;
}

async function openNow(file: SignedContent, itemKey: string, encryption: Encryption) {
  const opened = await open(itemKey, file.before.body, encryption);
  return opened === undefined ? undefined : contentOf(file, opened);
}

function contentOf(file: SignedContent, opened: Opened): OpenedContent {
  const inner = parseContent(opened.text);
  if (one(inner, "nntp2") !== String(file.format)) {
    throw new InvalidFile("a private item and what is sealed in it are in two versions of the format");
  }
  const wrong = inner.headers.find((h) => OUTSIDE.has(h.key));
  if (wrong !== undefined) throw new InvalidFile(`a sealed item has a "${wrong.key}" header inside`);
  const to = values(inner, "to");
  checkReaders(file.author, to);
  if (opened.count !== to.length + 1) throw new InvalidFile('a private item does not have one reader for each "to"');

  // A changeset sees a whole item, as it would a public one.
  const outside = file.before.headers.filter((h) => OUTSIDE.has(h.key));
  const whole = [...outside, ...inner.headers.filter((h) => h.key !== "nntp2")];
  const after = forward({ headers: whole, body: inner.body }, file.format);
  const headers = after.headers.filter((h) => !OUTSIDE.has(h.key));
  if (isSealed({ type: one({ headers }, "type") })) throw new InvalidFile("a private item is sealed in another");
  return { headers, body: after.body, to, again: () => opened.again(innerBytes(headers, after.body)) };
}
