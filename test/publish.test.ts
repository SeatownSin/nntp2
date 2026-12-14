import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { writeOwnPost } from "../src/own/items.ts";
import { publish, publishState } from "../src/own/publish.ts";
import { files, newUser } from "./helpers.ts";
import { IMAGES } from "./images.ts";

test("publish refuses a changed image and one no post uses, and warns about a very large tree", async () => {
  const user = await newUser("philLapsley");
  const dir = path.join(user.me, user.identity.publicKey, "files");
  await writeOwnPost(user.me, user.identity, { text: "x", images: [{ bytes: IMAGES.png, alt: "" }] });
  const [name] = files(user);
  const file = path.join(dir, name!);
  fs.appendFileSync(file, "x");
  await assert.rejects(publish(user.me, user.keyFile), /do not match its name/);
  fs.writeFileSync(file, IMAGES.png);
  assert.deepEqual((await publishState(user.me, user.keyFile)).warnings, []);

  const loose = path.join(dir, `${"0".repeat(64)}.png`);
  fs.writeFileSync(loose, "");
  fs.truncateSync(loose, 500_000_001);
  const state = await publishState(user.me, user.keyFile);
  assert.ok(state.problems.some((p) => p.includes("no post of yours uses this image")));
  assert.match(state.warnings.join(), /comes to 500\.1 MB/);
  fs.rmSync(loose);
  await publish(user.me, user.keyFile);
});
