/**
 * The signed file format shared by items and profiles:
 *
 *     sig: <signature>
 *     key: value
 *     key: value
 *
 *     body
 *
 * The signature covers every byte after the first line.
 */
import { CHANGESETS } from "./changesets/index.ts";
import { type Bytes, type Identity, verify } from "./keys.ts";
import { VERSION } from "./ref.ts";

/** Thrown when a file is malformed, or is not signed by its stated author. */
export class InvalidFile extends Error {}

/** Thrown for a file that its author did sign, in a format version later than this code knows. */
export class NewerFormat extends InvalidFile {}

export interface Header {
  readonly key: string;
  readonly value: string;
}

/** What a signed file says, without what every version has alike: `sig`, `nntp2` and `author`. */
export interface Content {
  /** In file order. */
  readonly headers: readonly Header[];
  readonly body: Bytes;
}

/**
 * Takes one file from one format version to the next. It is a pure function
 * of the file, and keeps every header it does not know. See "Changing the
 * format" in the structure skill.
 */
export interface Changeset {
  /** What changed, in one sentence, for the page that offers the upgrade. */
  readonly what: string;
  profile(content: Content): Content;
  item(content: Content): Content;
}

interface SignedFile extends Content {
  readonly sig: string;
  /** Every byte after the first line: what the signature covers. */
  readonly signed: Bytes;
}

/** A file whose signature is good, as the newest format version has it. */
export interface SignedContent extends Content {
  /** The author's public key. */
  readonly author: string;
  /** The format version the file itself is at. */
  readonly format: number;
}

/** The format version this code writes, in the `nntp2` header. It reads every one up to it. */
export const FORMAT = CHANGESETS.length + 1;

const NEWLINE = 0x0a;
const HEADER_KEY = /^[a-z0-9-]+$/;
const SIG_PREFIX = "sig: ";

/** Splits a file into its parts. Checks syntax only; see `readSigned`. */
function parseSigned(raw: Bytes): SignedFile {
  const firstEnd = raw.indexOf(NEWLINE);
  if (firstEnd < 0) throw new InvalidFile("no signature line");
  const first = decode(raw.subarray(0, firstEnd));
  if (!first.startsWith(SIG_PREFIX)) throw new InvalidFile('first line must start with "sig: "');
  const signed = raw.subarray(firstEnd + 1);

  let blank = -1;
  for (let i = 0; i + 1 < signed.length; i++) {
    if (signed[i] === NEWLINE && signed[i + 1] === NEWLINE) {
      blank = i;
      break;
    }
  }
  if (blank < 0) throw new InvalidFile("no blank line between headers and body");

  const headers = decode(signed.subarray(0, blank))
    .split("\n")
    .map((line): Header => {
      const split = line.indexOf(": ");
      const key = line.slice(0, split < 0 ? 0 : split);
      const value = line.slice(split + 2);
      if (!HEADER_KEY.test(key) || value.includes("\r")) {
        throw new InvalidFile(`bad header line ${JSON.stringify(line)}`);
      }
      return { key, value };
    });

  return { sig: first.slice(SIG_PREFIX.length), signed, headers, body: signed.subarray(blank + 2) };
}

function decode(bytes: Bytes): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new InvalidFile("headers are not valid UTF-8");
  }
}

/** Every value of a header, in file order. */
export function values(file: Pick<Content, "headers">, key: string): string[] {
  return file.headers.filter((h) => h.key === key).map((h) => h.value);
}

/** The value of a header that must appear exactly once. */
export function one(file: Pick<Content, "headers">, key: string): string {
  const found = values(file, key);
  if (found.length !== 1 || found[0] === undefined) {
    throw new InvalidFile(`want exactly one "${key}" header, found ${found.length}`);
  }
  return found[0];
}

/** The value of a header that may appear once, or not at all. */
export function optional(file: Pick<Content, "headers">, key: string): string | undefined {
  const found = values(file, key);
  if (found.length > 1) throw new InvalidFile(`more than one "${key}" header`);
  return found[0];
}

/** The headers that the code around a changeset reads and writes. */
const ENVELOPE = new Set(["nntp2", "author"]);

/**
 * Parses a file, checks its signature over the bytes as they are, and brings
 * what it says forward to the newest format version, in memory only. Throws
 * `InvalidFile` if it is malformed or not signed by its author, or by
 * `expected`: the public key whose tree it was found in. Throws `NewerFormat`
 * if that is all in order and the file is in a version still to come.
 */
export async function readSigned(raw: Bytes, expected?: string): Promise<SignedContent> {
  const file = parseSigned(raw);
  const author = one(file, "author");
  if (!(await verify(author, file.signed, file.sig))) {
    throw new InvalidFile("signature does not match the author and content");
  }
  if (expected !== undefined && expected !== author) {
    throw new InvalidFile(`file is signed by ${author}, not ${expected}`);
  }
  const version = one(file, "nntp2");
  if (!VERSION.test(version)) throw new InvalidFile(`bad format version ${JSON.stringify(version)}`);
  const format = Number(version);
  if (format > FORMAT) {
    throw new NewerFormat(
      `this file is in version ${version} of the format, and this nntp2 reads up to ${FORMAT}. Update nntp2 to read it.`,
    );
  }
  const headers = file.headers.filter((h) => !ENVELOPE.has(h.key));
  return { ...forward({ headers, body: file.body }, format), author, format };
}

/** Runs every changeset that a file at version `format` needs, in order. */
function forward(content: Content, format: number): Content {
  // What tells an item from a profile, in every version.
  const kind = values(content, "id").length > 0 ? "item" : "profile";
  /** What no changeset may change. */
  const fixed = ({ headers }: Content) =>
    JSON.stringify(headers.filter((h) => h.key === "id" || h.key === "version" || ENVELOPE.has(h.key)));
  return CHANGESETS.slice(format - 1).reduce((before, changeset, i) => {
    const after = changeset[kind](before);
    if (fixed(after) !== fixed(before)) {
      throw new Error(`the changeset to version ${format + i + 1} changed a header that no version may change`);
    }
    return after;
  }, content);
}

/** What changed in the format since version `format`, oldest first. */
export function changesSince(format: number): string[] {
  return CHANGESETS.slice(format - 1).map((changeset) => changeset.what);
}

/**
 * Builds and signs a file. The `nntp2` and `author` headers are added first;
 * `headers` follow in the order given.
 */
export async function writeSigned(identity: Identity, headers: readonly Header[], body: Bytes): Promise<Bytes> {
  const all = [{ key: "nntp2", value: String(FORMAT) }, { key: "author", value: identity.publicKey }, ...headers];
  let head = "";
  for (const { key, value } of all) {
    if (!HEADER_KEY.test(key)) throw new Error(`bad header name ${JSON.stringify(key)}`);
    if (/[\r\n]/.test(value)) throw new Error(`"${key}" must be a single line`);
    head += `${key}: ${value}\n`;
  }
  const signed = concat(new TextEncoder().encode(head + "\n"), body);
  const sig = await identity.sign(signed);
  return concat(new TextEncoder().encode(`${SIG_PREFIX}${sig}\n`), signed);
}

function concat(a: Uint8Array, b: Uint8Array): Bytes {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

/** Checks that a header value is an RFC 3339 time, and returns it unchanged. */
export function time(value: string, header: string): string {
  if (!TIME.test(value) || Number.isNaN(Date.parse(value))) {
    throw new InvalidFile(`"${header}" is not an RFC 3339 time`);
  }
  return value;
}

/** The current time, to the second, as it is written in headers. */
export function now(): string {
  return new Date().toISOString().replace(/\.\d+Z$/, "Z");
}
