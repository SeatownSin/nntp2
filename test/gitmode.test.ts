/** Reaching GitHub one way and then another, finding people there, and testing what is wrong. Nothing reaches GitHub. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { connect, findConnections, profileAt, refreshConnections } from "../src/connections.ts";
import { clone, quietEnv, readProblem, wayEnv, WAYS } from "../src/git.ts";
import { readOwnProfile } from "../src/own/profile.ts";
import { troubleshoot } from "../src/troubleshoot.ts";
import type { Troubleshooting } from "../src/views.ts";
import { connectionCreate, connectionTroubleshoot } from "../src/verbs/connection.ts";
import { Refused } from "../src/verbs/verb.ts";
import { NEEDS_BASH, newUser, publishedUser, publishProfile, type RemoteUser, tempDir } from "./helpers.ts";

const HTTPS = "https://github.com/philLapsley/philLapsley-nntp2.git";
const SSH = "git@github.com:philLapsley/philLapsley-nntp2.git";

/** The address that git would use, and whether it would ask `gh` to sign in. */
function asked(env: NodeJS.ProcessEnv, location: string) {
  const git = (...args: string[]) => spawnSync("git", args, { env, encoding: "utf8" }).stdout.trim();
  return {
    address: git("ls-remote", "--get-url", location),
    gh: git("config", "--get-all", "credential.https://github.com.helper").endsWith("!gh auth git-credential"),
  };
}

test("each way reaches the same repository, however it is written and whatever rules the user has", () => {
  assert.deepEqual([WAYS.https[0], WAYS.cli[0]], ["https", "cli"]);
  const home = tempDir("home");
  // People who use SSH often have git turn every HTTPS address into an SSH one, and the other way around.
  fs.writeFileSync(
    path.join(home, ".gitconfig"),
    '[url "git@github.com:"]\n insteadOf = https://github.com/\n[url "https://github.com/"]\n insteadOf = git@github.com:\n',
  );
  for (const token of [{}, { NNTP2_GITHUB_TOKEN: "secret" }]) {
    const env = { PATH: process.env["PATH"], HOME: home, GIT_CONFIG_NOSYSTEM: "1", ...token };
    for (const location of [HTTPS, SSH]) {
      assert.deepEqual(asked(wayEnv("https", location, env), location), { address: HTTPS, gh: false });
      assert.deepEqual(asked(wayEnv("cli", location, env), location), { address: HTTPS, gh: true });
      assert.deepEqual(asked(wayEnv("ssh", location, env), location), { address: SSH, gh: false });
    }
    const elsewhere = "git@gitlab.com:a/b.git";
    assert.equal(asked(wayEnv("https", elsewhere, env), elsewhere).address, elsewhere);
  }
});

test("git never asks for a password, whatever programs are set up to ask for one", async (t) => {
  // It also signs nobody in, so git goes on to ask.
  const server = http.createServer((_, res) => {
    res.writeHead(401, { "www-authenticate": 'Basic realm="x"' }).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const dir = tempDir("ask");
  const log = path.join(dir, "log");
  const ask = path.join(dir, "ask");
  fs.writeFileSync(ask, `#!/bin/sh\necho "$1" >> '${log}'\necho typed\n`, { mode: 0o755 });
  const config = path.join(dir, "gitconfig");
  // Git reads "\\" in its configuration as the start of an escape, so a path on Windows is written with "/".
  fs.writeFileSync(config, `[core]\n askPass = ${ask.replaceAll("\\", "/")}\n`);
  const set = { GIT_ASKPASS: ask, SSH_ASKPASS: ask, GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: "1" };
  const before = Object.fromEntries(Object.keys(set).map((k) => [k, process.env[k]]));
  t.after(() => {
    for (const [k, v] of Object.entries(before)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  Object.assign(process.env, set);
  const location = `http://127.0.0.1:${(server.address() as AddressInfo).port}/philLapsley-nntp2.git`;
  assert.match((await readProblem(location))!, /could not read Username/);
  await assert.rejects(clone(location, path.join(dir, "copy")), /could not read Username/);
  assert.equal(fs.existsSync(log), false, "no program was asked");

  for (const env of [quietEnv(), wayEnv("https", HTTPS), wayEnv("ssh", HTTPS), wayEnv("cli", location)]) {
    assert.deepEqual(
      [env["GIT_TERMINAL_PROMPT"], env["GIT_ASKPASS"], env["SSH_ASKPASS"], env["GCM_INTERACTIVE"]],
      ["0", "", "", "never"],
    );
  }
  assert.match(quietEnv({})["GIT_SSH_COMMAND"]!, /BatchMode=yes/);
});

test("an SSH command the user set up is kept, in batch mode, and one in the environment as it is", () => {
  const dir = tempDir("ssh");
  const config = (text: string) => {
    const file = path.join(dir, `gitconfig-${text.length}`);
    fs.writeFileSync(file, text);
    return { PATH: process.env["PATH"], GIT_CONFIG_GLOBAL: file, GIT_CONFIG_NOSYSTEM: "1" };
  };
  // As people on Windows set it, to use the SSH keys that Windows holds.
  const windows = config('[core]\n sshCommand = "C:/Windows/System32/OpenSSH/ssh.exe"\n');
  assert.equal(quietEnv(windows)["GIT_SSH_COMMAND"], "C:/Windows/System32/OpenSSH/ssh.exe -o BatchMode=yes");
  assert.equal(quietEnv({ ...windows, GIT_SSH_COMMAND: "my-ssh" })["GIT_SSH_COMMAND"], "my-ssh");
  assert.equal(quietEnv(config(""))["GIT_SSH_COMMAND"], "ssh -o BatchMode=yes");
});

/**
 * A computer that cannot reach anything over HTTPS, and whose SSH reaches
 * `github`, a directory of bare repositories, if it `works`. `gh` answers
 * with the repositories in it, unless it is not `signedIn`.
 */
function computer(t: TestContext, { works = true, signedIn = true } = {}) {
  const github = tempDir("github");
  const bin = tempDir("bin");
  const log = path.join(bin, "log");
  fs.writeFileSync(log, "");
  const script = (name: string, body: string) =>
    fs.writeFileSync(path.join(bin, name), `#!/bin/bash\n${body}\n`, { mode: 0o755 });
  // Git gives it the host, then `git-upload-pack '<account>/<name>.git'`.
  script(
    "ssh-stand-in",
    works
      ? `echo ssh >> '${log}'; command="\${@: -1}"; cd '${github}' && eval "$command"`
      : `echo ssh >> '${log}'; echo "git@github.com: Permission denied (publickey)." >&2; exit 255`,
  );
  script(
    "gh",
    signedIn
      ? `echo "gh $*" >> '${log}'
         case "$2" in
           user) echo facetcounter-test ;;
           users/nobody/*) echo "gh: Not Found (HTTP 404)" >&2; exit 1 ;;
           *) cat '${bin}/repos.json' ;;
         esac`
      : `echo "To get started with GitHub CLI, please run:  gh auth login" >&2; exit 4`,
  );
  const config = path.join(bin, "gitconfig");
  // Nothing listens on port 1, so this fails at once and nothing leaves the computer.
  fs.writeFileSync(config, "[http]\n proxy = http://127.0.0.1:1\n");
  const set = {
    PATH: `${bin}${path.delimiter}${process.env["PATH"]}`,
    GIT_SSH_COMMAND: path.join(bin, "ssh-stand-in"),
    GIT_CONFIG_GLOBAL: config,
    GIT_CONFIG_NOSYSTEM: "1",
    NNTP2_GITHUB_TOKEN: "",
  };
  const before = Object.fromEntries(Object.keys(set).map((k) => [k, process.env[k]]));
  Object.assign(process.env, set);
  t.after(() => {
    for (const [k, v] of Object.entries(before)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  const web = t.mock.method(globalThis, "fetch", () => Promise.reject(new TypeError("fetch failed")));
  return {
    web,
    calls: () => fs.readFileSync(log, "utf8"),
    /** Puts `user` on this GitHub, and gives the HTTPS address. */
    host: (user: RemoteUser, name: string) => {
      fs.mkdirSync(path.join(github, "philLapsley"), { recursive: true });
      fs.symlinkSync(user.url, path.join(github, "philLapsley", `${name}.git`));
      return `https://github.com/philLapsley/${name}.git`;
    },
    list: (...names: string[]) =>
      fs.writeFileSync(
        path.join(bin, "repos.json"),
        JSON.stringify(names.map((name) => ({ full_name: `philLapsley/${name}` }))),
      ),
  };
}

async function me() {
  const user = await newUser("brianKantor");
  const own = async () => (await readOwnProfile(user.me, user.identity.publicKey))!;
  return { ...user, own, dir: tempDir("connections") };
}

test(
  "a copy and a fetch go on to SSH when HTTPS fails, and the address is recorded as given",
  { skip: NEEDS_BASH },
  async (t) => {
    const phil = await publishedUser("philLapsley");
    const { me: meDir, identity, own, dir } = await me();
    const { host } = computer(t);
    const location = host(phil, "philLapsley-nntp2");

    const added = await connect(meDir, identity, dir, { location });
    assert.deepEqual([added.connection.location, added.warnings], [location, []]);
    await publishProfile(phil, "philLapsley", "New");
    for (const mode of ["https", "cli"] as const) {
      const { connections } = await refreshConnections(dir, (await own()).connections, undefined, mode);
      assert.deepEqual([connections[0]!.unreachable, connections[0]!.warnings], [undefined, []], mode);
      assert.equal(connections[0]!.profile?.bio, "New");
    }
    // Your own repository is reached only as its address says.
    await assert.rejects(clone(location, tempDir("plain")), /127\.0\.0\.1/);
  },
);

test(
  "when no way works, the connection keeps its copy and says that all were tried",
  { skip: NEEDS_BASH },
  async (t) => {
    computer(t, { works: false });
    await assert.rejects(clone(HTTPS, tempDir("x"), undefined, "https"), /tried over HTTPS.*command-line tool.*SSH/);
  },
);

test("the profile at an address is read and checked, on the branch if it is there", async () => {
  const phil = await publishedUser("philLapsley");
  assert.equal((await profileAt(phil.url)).publicKey, phil.identity.publicKey);
  spawnSync("git", ["-C", phil.work, "checkout", "-q", "-b", "try"]);
  await publishProfile(phil, "philOnTry");
  spawnSync("git", ["-C", phil.work, "push", "-q", "origin", "try"]);
  assert.equal((await profileAt(phil.url, "try")).handle, "philOnTry");
  assert.equal((await profileAt(phil.url, "other")).handle, "philLapsley");

  const file = path.join(phil.work, phil.identity.publicKey, "profile.txt");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("philOnTry", "forged"));
  spawnSync("git", ["-C", phil.work, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qam", "forge"]);
  spawnSync("git", ["-C", phil.work, "push", "-q", "origin", "try"]);
  await assert.rejects(profileAt(phil.url, "try"), /no profile yet/, "one that fails its check is not there");
  await assert.rejects(profileAt(path.join(phil.url, "gone")), /could not read/);
});

test(
  "an account gives each repository named as content, with whose it is and why one cannot be added",
  { skip: NEEDS_BASH },
  async (t) => {
    const phil = await publishedUser("philLapsley");
    const { own, identity, me: meDir, dir } = await me();
    const { host, list, web, calls } = computer(t);
    const location = host(phil, "philLapsley-nntp2");
    const { publicKey } = phil.identity;
    list("website", "philLapsley-nntp2", "nntp2", "gone-nntp2");

    const { account, found } = await findConnections(await own(), "@philLapsley");
    assert.equal(account, "philLapsley");
    assert.equal(web.mock.callCount(), 1, "GitHub is asked without gh first");
    assert.match(calls(), /^gh api users\/philLapsley\/repos/m, "and then with it");
    assert.deepEqual(found[0], { location, publicKey, handle: "philLapsley" });
    assert.deepEqual([found.length, found[1]!.publicKey], [2, undefined]);
    assert.match(found[1]!.problem!, /could not read/);

    list();
    assert.deepEqual(await findConnections(await own(), "philLapsley"), { account: "philLapsley", found: [] });
    await assert.rejects(findConnections(await own(), "nobody"), /no account called nobody/);
    await assert.rejects(findConnections(await own(), "two words"), /give a GitHub username/);

    await connect(meDir, identity, dir, { location });
    const again = await findConnections(await own(), location);
    assert.equal(again.account, undefined);
    assert.match(again.found[0]!.problem!, /already have a connection/);
  },
);

test("GitHub's own answer is used when it gives one, page after page", { skip: NEEDS_BASH }, async (t) => {
  const { own } = await me();
  const { web, calls, list } = computer(t, { works: false });
  const asked: string[] = [];
  web.mock.mockImplementation(((url: string) => {
    asked.push(url);
    const full = Array.from({ length: 100 }, (_, i) => ({ full_name: `philLapsley/r${i}` }));
    return Promise.resolve(Response.json(asked.length === 1 ? full : [{ full_name: "philLapsley/x-nntp2" }, {}]));
  }) as unknown as typeof fetch);
  const { found } = await findConnections(await own(), "philLapsley");
  assert.deepEqual([asked.length, found.length], [2, 1]);
  assert.doesNotMatch(calls(), /^gh api users/m);

  // Too many questions without a sign-in, so `gh` is asked.
  web.mock.mockImplementation(() => Promise.resolve(new Response("", { status: 403 })));
  list();
  assert.deepEqual((await findConnections(await own(), "philLapsley")).found, []);
});

test("when GitHub answers neither way, both reasons are given", { skip: NEEDS_BASH }, async (t) => {
  const { own } = await me();
  computer(t, { signedIn: false });
  await assert.rejects(findConnections(await own(), "philLapsley"), /could not reach api\.github\.com.*gh auth login/);
});

test("an alias that is their handle is not recorded, and a web address becomes the repository's", async () => {
  const phil = await publishedUser("philLapsley");
  const { me: meDir, identity, own, dir } = await me();
  await connect(meDir, identity, dir, { location: phil.url, alias: "philLapsley" });
  assert.equal((await own()).connections[0]!.alias, undefined);
  const { location, git } = connectionCreate.input({ location: "github.com/philLapsley/philLapsley-nntp2/issues" });
  assert.deepEqual([location, git], [HTTPS, "https"]);
  assert.throws(() => connectionCreate.input({ location: "x", git: "ssh" }), Refused);
});

/** Each test's result, by its name. */
const results = ({ checks }: Troubleshooting) => Object.fromEntries(checks.map((c) => [c.name, c.result]));

test(
  "what does not work is a note while something does, and a problem when nothing does",
  { skip: NEEDS_BASH },
  async (t) => {
    const phil = await publishedUser("philLapsley");
    const { me: meDir, identity, own, dir, keyFile } = await me();
    const { host, web } = computer(t, { signedIn: false });
    const location = host(phil, "philLapsley-nntp2");
    assert.deepEqual(results(await troubleshoot(dir, location)), {
      "Git is installed": "ok",
      "GitHub can be reached": "note",
      "The GitHub CLI is signed in": "note",
      "Git can read it over HTTPS": "note",
      "Git can read it with the GitHub CLI": "note",
      "Git can read it over SSH": "ok",
      "The repository has their profile": "ok",
      "The copy on this computer is sound": "ok",
    });

    const missing = await troubleshoot(dir, "https://github.com/philLapsley/gone-nntp2.git");
    assert.equal(results(missing)["GitHub can be reached"], "problem");
    assert.equal(results(missing)["Git can read it over SSH"], "problem");
    const fixes = missing.checks.flatMap((c) => c.fix ?? []);
    assert.ok(fixes.some((f) => f.startsWith("Open the address in a browser")));
    assert.equal(new Set(fixes).size, fixes.length, "the same advice is given once");
    assert.equal(results(missing)["The repository has their profile"], undefined, "there is nothing to read it with");

    // A token that has expired, which is never shown.
    process.env["NNTP2_GITHUB_TOKEN"] = "ghp_secret";
    web.mock.mockImplementation(() => Promise.resolve(new Response("", { status: 401 })));
    const expired = await troubleshoot(dir, location);
    assert.equal(results(expired)["GitHub takes the token in NNTP2_GITHUB_TOKEN"], "note");
    assert.doesNotMatch(JSON.stringify(expired), /ghp_secret/);
    process.env["NNTP2_GITHUB_TOKEN"] = "";

    // A git that was stopped, in the copy of someone found by name.
    await connect(meDir, identity, dir, { location });
    fs.writeFileSync(path.join(dir, "philLapsley", ".git", "index.lock"), "");
    const paths = { meDir, keyFile, connectionsDir: dir };
    const stopped = await connectionTroubleshoot.run(paths, { who: "PHILLAPSLEY" });
    assert.equal(stopped.location, location);
    assert.equal(results(stopped)["The copy on this computer is sound"], "problem");
    await assert.rejects(connectionTroubleshoot.run(paths, { who: "nobody" }), /no connection called nobody/);

    // Someone else's profile where theirs was.
    const [connection] = (await own()).connections;
    const other = await troubleshoot(dir, location, { ...connection!, publicKey: "a".repeat(64) });
    assert.equal(results(other)["The repository has their profile"], "problem");
  },
);

test("an address that is not on GitHub has one way to be read", async () => {
  const phil = await publishedUser("philLapsley");
  const dir = tempDir("connections");
  assert.deepEqual(results(await troubleshoot(dir, phil.url)), {
    "Git is installed": "ok",
    "Git can read the address": "ok",
    "The repository has their profile": "ok",
    "The copy on this computer is sound": "ok",
  });
  const gone = await troubleshoot(dir, path.join(phil.url, "gone"));
  assert.match(gone.checks[1]!.fix!, /Open the address/);
});
