/** Working on a branch of every content repository, and the experiments script. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { branchName, root } from "../src/config.ts";
import { connect, refreshConnections } from "../src/connections.ts";
import { currentBranch, deleteRemoteBranch } from "../src/git.ts";
import { loadKeyFile } from "../src/own/keyfile.ts";
import { readOwnProfile, updateOwnProfile } from "../src/own/profile.ts";
import { publish, publishState } from "../src/own/publish.ts";
import { initRepository } from "../src/own/repository.ts";
import { git, newUser, type NewUser, tempDir } from "./helpers.ts";

/** A user with a profile published on `main`. */
async function published(handle: string): Promise<NewUser> {
  const user = await newUser(handle);
  await publish(user.me, user.keyFile);
  return user;
}

/** A second checkout of the user's repository, on `branch`, with the same key file. */
async function onBranch(user: NewUser, branch: string): Promise<string> {
  const me = path.join(tempDir("branch"), "me");
  await initRepository(me, user.keyFile, { location: user.url }, branch);
  return me;
}

const bioOf = async (me: string, user: NewUser) => (await readOwnProfile(me, user.identity.publicKey))?.bio;

test("a branch name is safe in a path, a URL and a git command", () => {
  assert.equal(branchName(""), undefined);
  assert.equal(branchName("try-2"), "try-2");
  for (const bad of ["-x", "a/b", "..", "A", "a b", "a..b"]) assert.throws(() => branchName(bad), /bad branch/, bad);
});

test("publishing on a branch leaves the default branch and the other checkout alone", async () => {
  const user = await published("brianKantor");
  const main = git(user.url, "rev-parse", "main");
  const me = await onBranch(user, "try");
  assert.equal(currentBranch(me), "try");
  assert.equal(fs.existsSync(path.join(me, "identity.key")), false, "the key is not copied");
  assert.equal((await publishState(me, user.keyFile, "try")).unpushed, 0, "what main has is published");

  await updateOwnProfile(me, user.identity, { bio: "on a branch" });
  assert.equal((await publish(me, user.keyFile, "try")).pushed, true);
  assert.equal(git(user.url, "rev-parse", "main"), main);
  assert.notEqual(git(user.url, "rev-parse", "try"), main);
  assert.equal(await bioOf(user.me, user), "");

  const again = await onBranch(user, "try");
  assert.equal(await bioOf(again, user), "on a branch", "a second checkout carries on from the branch");
});

test("publishing is refused when the checkout is not on the branch in the settings", async () => {
  const user = await published("brianKantor");
  await updateOwnProfile(user.me, user.identity, { bio: "meant for a branch" });
  await assert.rejects(publish(user.me, user.keyFile, "try"), /is on main, but the branch setting is try/);
  assert.equal(git(user.url, "branch", "--list", "try"), "");
});

test("a branch cannot be started before anything is published", async () => {
  const user = await newUser("brianKantor");
  const me = path.join(tempDir("branch"), "me");
  await assert.rejects(initRepository(me, user.keyFile, { location: user.url }, "try"), /nothing published yet/);
  assert.equal(fs.existsSync(me), false, "nothing is left behind");
});

test("connections are read from the branch when they have it, and the default branch when not", async () => {
  const [brian, phil] = [await published("brianKantor"), await published("philLapsley")];
  const me = await onBranch(brian, "try");
  const dir = tempDir("connections");
  const identity = await loadKeyFile(brian.keyFile);
  const bio = (view: { profile?: { bio: string } } | undefined) => view?.profile?.bio;

  assert.equal(bio(await connect(me, identity, dir, { location: phil.url }, "try")), "", "phil has no such branch yet");
  const lines = (await readOwnProfile(me, identity.publicKey))!.connections;
  const fetched = async () => bio((await refreshConnections(dir, lines, "try")).connections[0]);

  const philMe = await onBranch(phil, "try");
  await updateOwnProfile(philMe, phil.identity, { bio: "on a branch" });
  await publish(philMe, phil.keyFile, "try");
  assert.equal(await fetched(), "on a branch");
  assert.equal(
    bio((await refreshConnections(dir, lines)).connections[0]),
    "",
    "without the setting, the default branch",
  );
  assert.equal(await fetched(), "on a branch");
  assert.equal(
    bio((await refreshConnections(tempDir("connections"), lines, "try")).connections[0]),
    "on a branch",
    "a new copy",
  );

  assert.equal(await deleteRemoteBranch(philMe, "try"), true);
  assert.equal(await deleteRemoteBranch(philMe, "try"), false, "it is gone");
  assert.equal(await fetched(), "", "a deleted branch stops showing");
});

test("the default branch is never deleted", async () => {
  const user = await published("brianKantor");
  await assert.rejects(deleteRemoteBranch(user.me, "main"), /default branch/);
  assert.notEqual(git(user.url, "rev-parse", "main"), "");
});

test("an experiment starts for everyone, carries on, and resets without touching main or me/", async () => {
  const sim = tempDir("sim");
  const me = await published("facetcounter-test");
  const phil = await published("philLapsley");
  fs.mkdirSync(path.join(sim, "philLapsley"));
  fs.renameSync(phil.me, path.join(sim, "philLapsley", "me"));
  const philKey = path.join(sim, "philLapsley", "me", "identity.key");
  await updateOwnProfile(me.me, me.identity, { bio: "not published" });
  const experiments = path.join(tempDir("experiments"), "all");
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [path.join(root, "scripts/experiment.ts"), ...args], {
      encoding: "utf8",
      env: { ...process.env, NNTP2_ME_DIR: me.me, NNTP2_SIM_DIR: sim, NNTP2_EXPERIMENTS_DIR: experiments },
    });

  const started = run("start", "try");
  assert.equal(started.status, 0, started.stderr);
  const philMe = path.join(experiments, "try", "philLapsley", "me");
  const settings = JSON.parse(fs.readFileSync(path.join(experiments, "try", "philLapsley", "local.json"), "utf8")) as {
    me: { dir: string };
    identity: { keyFile: string };
    branch: string;
  };
  assert.deepEqual([settings.me.dir, settings.identity.keyFile, settings.branch], [philMe, philKey, "try"]);
  await updateOwnProfile(philMe, phil.identity, { bio: "experiment" });
  await publish(philMe, philKey, "try");
  assert.match(run("start", "try").stdout, /philLapsley: already on try/);
  assert.equal(await bioOf(philMe, phil), "experiment", "starting again keeps what is there");

  const reset = run("reset", "try");
  assert.equal(reset.status, 0, reset.stderr);
  assert.match(reset.stdout, /philLapsley: deleted try/);
  assert.match(reset.stdout, /me: had published nothing/);
  assert.equal(fs.existsSync(path.join(experiments, "try")), false);
  assert.equal(git(phil.url, "branch", "--format=%(refname:short)").trim(), "main");
  assert.equal(await bioOf(me.me, me), "not published", "your own checkout is as it was");
  assert.ok(fs.existsSync(philKey), "the key file is as it was");

  assert.equal(run("reset", "try").status, 1);
  assert.equal(run("reset", "main").status, 2);
  assert.equal(run("start", "../x").status, 1);
});
