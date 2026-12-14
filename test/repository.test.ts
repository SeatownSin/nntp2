import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { publish } from "../src/own/publish.ts";
import { ownStatus } from "../src/own/repository.ts";
import { FORMAT } from "../src/signed.ts";
import { git, newUser, signedAt } from "./helpers.ts";

test("the status names other profiles that are committed, until their removal is committed", async () => {
  const user = await newUser("brianKantor");
  const other = await newUser("philLapsley");
  const key = other.identity.publicKey;
  const others = async () => (await ownStatus(user.me, user.keyFile)).otherProfiles;
  await publish(user.me, user.keyFile);
  assert.equal(await others(), undefined);

  fs.cpSync(path.join(other.me, key), path.join(user.me, key), { recursive: true });
  const invalid = "a".repeat(64);
  fs.mkdirSync(path.join(user.me, invalid));
  fs.writeFileSync(path.join(user.me, invalid, "profile.txt"), "not a profile");
  assert.equal(await others(), undefined, "what is not committed is not published");

  git(user.me, "add", key, invalid);
  git(user.me, "commit", "-qm", "another user");
  assert.deepEqual(await others(), [key], "an invalid profile stops no one");
  fs.writeFileSync(path.join(user.me, key, "profile.txt"), await signedAt(other.identity, FORMAT + 1, []));
  git(user.me, "commit", "-qam", "upgraded");
  assert.deepEqual(await others(), [key], "one in a newer format does");

  fs.rmSync(path.join(user.me, key), { recursive: true });
  await publish(user.me, user.keyFile);
  assert.deepEqual(await others(), [key], "a publish does not commit the removal");

  git(user.me, "rm", "-rq", key);
  git(user.me, "commit", "-qm", "remove");
  assert.equal(await others(), undefined);
});
