import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { test } from "node:test";
import { push } from "../src/git.ts";
import { git, newUser } from "./helpers.ts";

/** Serves the bare repository at `dir` over HTTP, and refuses a request sent in chunks, as some servers do. */
function refusesChunks(dir: string): http.Server {
  return http.createServer((req, res) => {
    if (req.headers["transfer-encoding"] !== undefined) {
      req.resume();
      res.writeHead(400).end();
      return;
    }
    const url = new URL(req.url!, "http://localhost");
    const backend = spawn("git", ["http-backend"], {
      env: {
        ...process.env,
        GIT_PROJECT_ROOT: dir,
        GIT_HTTP_EXPORT_ALL: "1",
        PATH_INFO: url.pathname,
        QUERY_STRING: url.search.slice(1),
        REQUEST_METHOD: req.method,
        CONTENT_TYPE: req.headers["content-type"] ?? "",
        CONTENT_LENGTH: req.headers["content-length"] ?? "",
      },
    });
    req.pipe(backend.stdin);
    const out: Buffer[] = [];
    backend.stdout.on("data", (b: Buffer) => out.push(b));
    backend.on("close", () => {
      const all = Buffer.concat(out);
      const end = all.indexOf("\r\n\r\n");
      for (const line of all.subarray(0, end).toString().split("\r\n")) {
        const colon = line.indexOf(":");
        res.setHeader(line.slice(0, colon), line.slice(colon + 1).trim());
      }
      res.end(all.subarray(end + 4));
    });
  });
}

test("a push with images in it reaches a server that refuses a request sent in chunks", async (t) => {
  const user = await newUser("philLapsley");
  git(user.url, "config", "http.receivepack", "true");
  const server = refusesChunks(user.url);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  git(user.me, "remote", "set-url", "origin", `http://127.0.0.1:${(server.address() as AddressInfo).port}/`);

  // Random, so that git cannot make it smaller. More than one image may take.
  fs.writeFileSync(path.join(user.me, "large"), randomBytes(6_000_000));
  git(user.me, "add", "large");
  git(user.me, "commit", "-qm", "large");
  await push(user.me, git(user.me, "rev-parse", "HEAD").trim());
  assert.equal(git(user.url, "rev-parse", "main"), git(user.me, "rev-parse", "HEAD"));
});
