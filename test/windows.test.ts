/**
 * start.cmd and nntp2.cmd, which start the app and the command on Windows,
 * and the line install.ps1 gives for the command in PowerShell.
 * Each runs from another folder, through a checkout whose path has a space
 * in it: a junction to this one, which Windows makes without asking for an
 * administrator.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { root } from "../src/config.ts";
import { newUser } from "./helpers.ts";

const skip = process.platform !== "win32" && "start.cmd and nntp2.cmd are for Windows";

/** This checkout, at a path with a space in it, and somewhere else to start from. */
function checkout(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nntp2-cmd-"));
  const spaced = path.join(dir, "Brian Kantor", "nntp2");
  fs.mkdirSync(path.dirname(spaced));
  fs.symlinkSync(root, spaced, "junction");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const elsewhere = path.join(dir, "elsewhere");
  fs.mkdirSync(elsewhere);
  // Windows does not tell PATH from Path, and two of them would be one at random.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== "path"));
  return {
    spaced,
    elsewhere,
    env: {
      ...env,
      PATH: process.env["PATH"] ?? "",
      // mise trusted this checkout at its own path, and the junction is another.
      MISE_TRUSTED_CONFIG_PATHS: spaced,
      NNTP2_ME_DIR: path.join(dir, "me"),
      NNTP2_CONNECTIONS_DIR: path.join(dir, "connections"),
    },
  };
}

test("on Windows, nntp2.cmd runs the command from any folder, with the arguments it was given", { skip }, (t) => {
  const { spaced, elsewhere, env } = checkout(t);
  const run = spawnSync("cmd.exe", ["/d", "/c", path.join(spaced, "nntp2.cmd"), "identity", "show", "--json"], {
    cwd: elsewhere,
    env,
    encoding: "utf8",
  });
  assert.equal(run.status, 0, run.stderr);
  const status = JSON.parse(run.stdout) as { stage: string; shell: string; meDir: string };
  assert.deepEqual([status.stage, status.shell, status.meDir], ["no-repo", "powershell", env.NNTP2_ME_DIR]);

  const wrong = spawnSync("cmd.exe", ["/d", "/c", path.join(spaced, "nntp2.cmd"), "file", "get", "a", "b"], {
    cwd: elsewhere,
    env,
    encoding: "utf8",
  });
  assert.equal(wrong.status, 2, "a public key that is not one is a mistake in the arguments");
});

test("on Windows, without mise, start.cmd and nntp2.cmd say to run the installer", { skip }, (t) => {
  const { spaced, elsewhere, env } = checkout(t);
  const system = path.join(process.env["SystemRoot"] ?? "C:\\Windows", "System32");
  for (const script of ["start.cmd", "nntp2.cmd"]) {
    const run = spawnSync("cmd.exe", ["/d", "/c", path.join(spaced, script)], {
      cwd: elsewhere,
      env: { ...env, PATH: system },
      encoding: "utf8",
      input: "\r\n",
    });
    assert.equal(run.status, 1, script);
    assert.match(run.stdout + run.stderr, /Run install\\install\.cmd, then open a new\s+window/, script);
  }
});

test("on Windows, start.cmd starts the app from any folder", { skip, timeout: 60_000 }, async (t) => {
  const { spaced, elsewhere, env } = checkout(t);
  const port = 4700 + Math.floor(Math.random() * 200);
  const app = spawn("cmd.exe", ["/d", "/c", path.join(spaced, "start.cmd")], {
    cwd: elsewhere,
    env: { ...env, PORT: String(port) },
    stdio: "ignore",
  });
  // cmd.exe goes, and the server it started stays, unless the whole tree is stopped.
  t.after(() => spawnSync("taskkill", ["/pid", String(app.pid), "/t", "/f"]));
  const until = Date.now() + 45_000;
  let answer: Response | undefined;
  while (answer === undefined && Date.now() < until) {
    answer = await fetch(`http://127.0.0.1:${port}/api/identity/show`).catch(async () => {
      await new Promise((resolve) => setTimeout(resolve, 250));
      return undefined;
    });
  }
  assert.ok(answer, "the app answers");
  assert.equal(((await answer.json()) as { stage: string }).stage, "no-repo");
});

test("on Windows, the line install.ps1 gives for PowerShell signs the text as it was typed", { skip }, async (t) => {
  const { spaced, elsewhere, env } = checkout(t);
  const user = await newUser("brianKantor");
  // What the command prompt, and so nntp2.cmd, would change or stop at.
  const text = "fish&chips, 100% of %USERPROFILE%, a|b <c> ^d";
  const line = `& (mise -C '${spaced}' which node) '${spaced}\\src\\cli.ts' post create -m '${text}'`;
  const run = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", line], {
    cwd: elsewhere,
    env: { ...env, NNTP2_ME_DIR: user.me },
    encoding: "utf8",
  });
  assert.equal(run.status, 0, run.stderr);
  const key = run.stdout.split(/\r?\n/)[0]!;
  assert.ok(fs.readFileSync(path.join(user.me, `${key}.txt`), "utf8").includes(text));
});

test("on Windows, start.cmd waits when the app stops with an error, so that it can be read", { skip }, async (t) => {
  const { spaced, elsewhere, env } = checkout(t);
  // A port that something else has.
  const other = (await import("node:net")).createServer();
  await new Promise<void>((resolve) => other.listen(0, "127.0.0.1", resolve));
  t.after(() => other.close());
  const port = (other.address() as { port: number }).port;
  const run = spawnSync("cmd.exe", ["/d", "/c", path.join(spaced, "start.cmd")], {
    cwd: elsewhere,
    env: { ...env, PORT: String(port) },
    encoding: "utf8",
    input: "\r\n",
    timeout: 45_000,
  });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /Press any key to continue/);
});
