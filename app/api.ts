/**
 * The local app's JSON API: a route for each verb in `src/verbs/`, at
 * `/api/<thing>/<action>`. Takes every path as an argument, so tests can run
 * it against a temp content repository without touching configuration.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { IMAGE_TYPES, kindOf, MAX_IMAGE_BYTES, MAX_IMAGES } from "../src/image.ts";
import type { Bytes } from "../src/keys.ts";
import { fileGet } from "../src/verbs/file.ts";
import { VERBS } from "../src/verbs/index.ts";
import { postCreate } from "../src/verbs/post.ts";
import { NotFound, type Paths, Refused } from "../src/verbs/verb.ts";

export type { Paths };

/**
 * Reports whether a request comes from this app's own page. A page on another
 * site can make the browser send requests to 127.0.0.1, so checking where
 * the server listens is not enough. A foreign `Host` also stops DNS
 * rebinding, where another site's name is pointed at 127.0.0.1.
 */
export function isOwnOrigin(req: IncomingMessage, port: number): boolean {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (req.headers.host === undefined || !hosts.includes(req.headers.host)) return false;
  const origin = req.headers.origin;
  return origin === undefined || hosts.some((h) => origin === `http://${h}`);
}

/**
 * Answers a request under `/api/`. Returns false for any other path, so the
 * caller can serve the front end.
 */
export async function handleApi(req: IncomingMessage, res: ServerResponse, paths: Paths): Promise<boolean> {
  const { pathname } = new URL(req.url ?? "/", "http://localhost");
  if (!pathname.startsWith("/api/")) return false;
  try {
    await answer(req, res, pathname, paths);
  } catch (e) {
    const code = e instanceof NotFound ? 404 : e instanceof Refused ? 400 : 500;
    send(res, code, { error: e instanceof Error ? e.message : String(e) });
  }
  return true;
}

/** Runs the verb that the method and the path name, and sends its result. */
async function answer(req: IncomingMessage, res: ServerResponse, pathname: string, paths: Paths): Promise<void> {
  const method = req.method ?? "GET";
  const [thing, action, ...rest] = pathname.slice("/api/".length).split("/");
  const verb = VERBS.find((v) => v.thing === thing && v.action === action);
  // An `img` can only name a path, so the input of `file get` is in it: `<public key>/<name>`.
  const inPath = verb === fileGet ? 2 : 0;
  if (verb === undefined || method !== (verb.changes ? "POST" : "GET") || rest.length !== inPath) {
    throw new NotFound(`no route ${method} ${pathname}`);
  }
  if (verb === fileGet) {
    const input = fileGet.input({ author: rest[0], name: rest[1] });
    sendFile(res, input.name, await fileGet.run(paths, input));
    return;
  }
  const given = verb.changes ? await readJson(req, verb === postCreate ? MAX_POST_BODY : MAX_BODY) : {};
  send(res, 200, await verb.run(paths, verb.input(given)));
}

/** Sends an image. */
function sendFile(res: ServerResponse, name: string, bytes: Bytes): void {
  res.writeHead(200, {
    "content-type": IMAGE_TYPES[kindOf(name)],
    "content-length": bytes.length,
    "cache-control": "no-store",
    // Someone else made this file: the browser may draw it, and nothing more.
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    // Another site's page could otherwise load it to learn whom you read.
    "cross-origin-resource-policy": "same-origin",
  });
  res.end(bytes);
}

function send(res: ServerResponse, code: number, body: unknown): void {
  res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

const MAX_BODY = 64 * 1024;

/** A post carries its images, which base64 makes a third larger. */
const MAX_POST_BODY = 2 * MAX_BODY + MAX_IMAGES * Math.ceil(MAX_IMAGE_BYTES / 3) * 4;

/** The body, parsed. An empty one is an empty input: several verbs take none. */
async function readJson(req: IncomingMessage, max: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > max) throw new Refused("request body too large");
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new Refused("request body is not JSON");
  }
}
