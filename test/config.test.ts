import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { resolvePath, root } from "../src/config.ts";
import { git, NEEDS_BASH, ownCode, tempDir } from "./helpers.ts";

/** An absolute path as this system writes it: `/repo` is `C:\\repo` on Windows. */
const abs = (p: string): string => path.resolve(p);

/** What a fresh process imports to read the configuration. */
const configModule = JSON.stringify(pathToFileURL(path.join(root, "src/config.ts")).href);

test("relative paths resolve against the base, not the current directory", () => {
  assert.equal(resolvePath(abs("/repo"), "me"), path.join(abs("/repo"), "me"));
  assert.equal(resolvePath(abs("/repo"), abs("/elsewhere/me")), abs("/elsewhere/me"));
});

test("a leading ~ means the home directory", () => {
  assert.equal(resolvePath(abs("/repo"), "~/keys/id.key"), path.join(os.homedir(), "keys/id.key"));
  assert.equal(resolvePath(abs("/repo"), "~"), os.homedir());
  assert.equal(resolvePath(abs("/repo"), "~user/x"), path.join(abs("/repo"), "~user/x"));
  // A Windows path may use either separator. Elsewhere "\\" can be part of a name.
  const backslash = process.platform === "win32" ? path.join(os.homedir(), "keys") : path.join(abs("/repo"), "~\\keys");
  assert.equal(resolvePath(abs("/repo"), "~\\keys"), backslash);
});

// Loads the config in a fresh process, so the test controls the environment
// and the directory the tool is run from.
function load(env: Record<string, string>, cwd: string): Record<string, string> {
  const result = loading(env, cwd);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout) as Record<string, string>;
}

function loading(env: Record<string, string>, cwd = os.tmpdir()) {
  const script = `import { config } from ${configModule};
    console.log(JSON.stringify(config));`;
  return spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd,
    env: { PATH: process.env["PATH"] ?? "", ...env },
    encoding: "utf8",
  });
}

// A copy of the committed config files alone, so a config/local.json on this
// machine, such as the one in every worktree, cannot change the result.
function committed(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nntp2-config-"));
  for (const file of ["default.json", "custom-environment-variables.json"]) {
    fs.copyFileSync(path.join(root, "config", file), path.join(dir, file));
  }
  return dir;
}

test("defaults are found when run from another directory", () => {
  assert.deepEqual(load({ NODE_CONFIG_DIR: committed() }, os.tmpdir()), {
    meDir: path.join(root, "me"),
    connectionsDir: path.join(root, "connections"),
    keyFile: path.join(root, "me", "identity.key"),
  });
});

test("the repository's config directory is used by default", () => {
  const config = load({}, os.tmpdir());
  for (const key of ["meDir", "connectionsDir", "keyFile"]) {
    assert.ok(path.isAbsolute(config[key] ?? ""), key);
  }
});

test("environment variables override the files", () => {
  const config = load(
    { NODE_CONFIG_DIR: committed(), NNTP2_ME_DIR: abs("/tmp/elsewhere"), NNTP2_KEY_FILE: "~/id.key" },
    os.tmpdir(),
  );
  assert.equal(config["meDir"], abs("/tmp/elsewhere"));
  assert.equal(config["keyFile"], path.join(os.homedir(), "id.key"));
  assert.equal(config["connectionsDir"], path.join(root, "connections"));
});

test("the key file follows your content repository", () => {
  const config = load({ NODE_CONFIG_DIR: committed(), NNTP2_ME_DIR: abs("/tmp/elsewhere") }, os.tmpdir());
  assert.equal(config["keyFile"], path.join(abs("/tmp/elsewhere"), "identity.key"));
  assert.equal(config["connectionsDir"], path.join(root, "connections"));
});

test("a connections directory where a fetch would delete something else is refused", () => {
  const user = tempDir("user");
  const me = path.join(user, "me");
  const keys = path.join(user, "keys");
  fs.mkdirSync(me);
  fs.mkdirSync(keys);
  const link = path.join(tempDir("links"), "user");
  fs.symlinkSync(user, link);
  const toCode = path.join(tempDir("links"), "src");
  fs.symlinkSync(path.join(root, "src"), toCode);
  const keyFile = path.join(keys, "id.key");
  const refused: [dir: string, names: string][] = [
    ["", "the nntp2 code"],
    [root, "the nntp2 code"],
    [path.dirname(root), "the nntp2 code"],
    [me, "your content repository"],
    [user, "your content repository"],
    [link, "your content repository"],
    [keys, "your key file"],
    [path.join(me, "0".repeat(64)), "is inside your content repository"],
    [path.join(link, "me", "new"), "is inside your content repository"],
    ["src", "is inside the nntp2 code"],
    [".git", "is inside the nntp2 code"],
    ["not-made-yet", "is inside the nntp2 code"],
    [toCode, "is inside the nntp2 code"],
  ];
  for (const [dir, names] of refused) {
    // Through a file, because an empty environment variable counts as not set.
    const NODE_CONFIG_DIR = committed();
    fs.writeFileSync(path.join(NODE_CONFIG_DIR, "local.json"), JSON.stringify({ connections: { dir } }));
    const result = loading({ NODE_CONFIG_DIR, NNTP2_ME_DIR: me, NNTP2_KEY_FILE: keyFile });
    assert.notEqual(result.status, 0, `${JSON.stringify(dir)} was accepted`);
    assert.ok(result.stderr.includes(`bad connections.dir ${JSON.stringify(dir)}`), result.stderr);
    assert.ok(result.stderr.includes(names), result.stderr);
  }
});

test("a connections directory beside your content repository is accepted, also one not made yet", () => {
  const user = tempDir("user");
  for (const name of ["connections", "me-connections", "..connections"]) {
    const dir = path.join(user, name);
    const env = { NODE_CONFIG_DIR: committed(), NNTP2_ME_DIR: path.join(user, "me"), NNTP2_CONNECTIONS_DIR: dir };
    assert.equal(load(env, os.tmpdir())["connectionsDir"], dir);
  }
});

test("a fetch with an empty connections.dir deletes nothing", () => {
  const code = ownCode();
  const cli = (...args: string[]) =>
    spawnSync(process.execPath, [path.join(code.root, "src/cli.ts"), ...args], {
      env: { PATH: process.env["PATH"] ?? "" },
      encoding: "utf8",
    });
  const me = path.join(code.root, "me");
  fs.mkdirSync(me);
  git(me, "init", "--quiet");
  for (const args of [
    ["identity", "create"],
    ["identity", "set", "--handle", "brianKantor"],
  ]) {
    const run = cli(...args);
    assert.equal(run.status, 0, run.stderr);
  }
  const before = fs.readdirSync(code.root).sort();
  const local = path.join(code.root, "config/local.json");
  fs.writeFileSync(local, JSON.stringify({ connections: { dir: "" } }));

  const pull = cli("connection", "pull");
  assert.deepEqual(fs.readdirSync(code.root).sort(), before);
  assert.ok(fs.existsSync(path.join(me, "identity.key")));
  assert.equal(pull.status, 1);
  assert.match(pull.stderr, /bad connections\.dir ""/);
});

// What the server and the scripts ask for, in a fresh process as above.
function serverSettings(env: Record<string, string>): unknown {
  const script = `import * as c from ${configModule};
    console.log(JSON.stringify([c.appPort(), c.walkthroughPort(), c.chromeSetting() ?? null,
      c.simulationDirIn(${JSON.stringify(abs("/beside"))}), c.experimentsDirIn(${JSON.stringify(abs("/beside"))})]));`;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: os.tmpdir(),
    env: { PATH: process.env["PATH"] ?? "", NODE_CONFIG_DIR: committed(), ...env },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test("the server and the scripts have defaults, and the environment overrides them", () => {
  const beside = (name: string) => path.join(abs("/beside"), name);
  assert.deepEqual(serverSettings({}), [4000, 4200, null, beside("nntp2-sim"), beside("nntp2-experiments")]);
  const [chrome, sim, experiments] = [abs("/chrome"), abs("/sim"), abs("/experiments")];
  assert.deepEqual(
    serverSettings({ PORT: "4100", CHROME: chrome, NNTP2_SIM_DIR: sim, NNTP2_EXPERIMENTS_DIR: experiments }),
    [4100, 4100, chrome, sim, experiments],
  );
});

test("a bad port stops what uses it, and no other command", () => {
  for (const PORT of ["abc", "0", "65536", "40.5"]) {
    assert.throws(() => serverSettings({ PORT }), /bad port/, PORT);
  }
  assert.equal(load({ NODE_CONFIG_DIR: committed(), PORT: "abc" }, os.tmpdir())["meDir"], path.join(root, "me"));
});

// Neither run gets as far as starting a server.
test("sim.sh takes its settings from the same files", { skip: NEEDS_BASH }, () => {
  const dir = committed();
  fs.writeFileSync(path.join(dir, "local.json"), JSON.stringify({ simulation: { dir: "/no/such/sim" } }));
  const sim = (env: Record<string, string>) =>
    spawnSync(path.join(root, "scripts/sim.sh"), ["--no-open", "philLapsley"], {
      env: { ...process.env, NODE_CONFIG_DIR: dir, ...env },
      encoding: "utf8",
    });
  const unknown = sim({});
  assert.equal(unknown.status, 2, unknown.stderr);
  assert.match(unknown.stderr, /no simulated user philLapsley in \/no\/such\/sim/);
  const bad = sim({ PORT: "abc" });
  assert.equal(bad.status, 2, bad.stderr);
  assert.match(bad.stderr, /bad port "abc"/);
});
