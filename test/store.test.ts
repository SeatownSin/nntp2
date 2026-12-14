import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { readItem } from "../src/item.ts";
import {
  editOwnItem,
  ownStatus,
  publish,
  publishState,
  removeOwnItem,
  removeOwnVersion,
  writeOwnItem,
  writeOwnPost,
} from "../src/store.ts";
import { FORMAT } from "../src/signed.ts";
import { git, newUser, type NewUser, remoteFiles, signedAt } from "./helpers.ts";
import { IMAGES, SECRET, SVG, TAGGED } from "./images.ts";

const text = (s: string) => new TextEncoder().encode(s);

test("an edit of a reply keeps its type and refs, and keeps version 1", async () => {
  const user = await newUser("brianKantor");
  const to = { author: "a".repeat(64), id: "b".repeat(32), version: 3 };
  const first = await writeOwnItem(user.me, user.identity, { type: "text/plain", refs: [to], body: text("one") });
  const second = await editOwnItem(user.me, user.identity, first.id, { body: text("two") });
  assert.equal(second.version, 2);
  const dir = path.join(user.me, user.identity.publicKey, first.id);
  assert.deepEqual(fs.readdirSync(dir).sort(), ["1.txt", "2.txt"]);
  const item = await readItem(new Uint8Array(fs.readFileSync(path.join(dir, "2.txt"))), second);
  assert.equal(item.type, "text/plain");
  assert.deepEqual(item.refs, [to]);
  assert.equal(new TextDecoder().decode(item.body), "two");
});

test("removing the last version removes the content's directory", async () => {
  const user = await newUser("brianKantor");
  const key = await writeOwnItem(user.me, user.identity, { body: text("only") });
  assert.equal(await removeOwnVersion(user.me, user.identity.publicKey, key.id, 2), false, "no version 2");
  assert.equal(await removeOwnVersion(user.me, user.identity.publicKey, key.id, 1), true);
  assert.equal(fs.existsSync(path.join(user.me, user.identity.publicKey, key.id)), false);
  await assert.rejects(editOwnItem(user.me, user.identity, key.id, { body: text("x") }), /no content/);
});

/** The names in a user's `files/`. */
function files(user: NewUser): string[] {
  const dir = path.join(user.me, user.identity.publicKey, "files");
  return fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
}

test("a post with images names them, shows them after its text, and holds nothing the camera wrote", async () => {
  const user = await newUser("philLapsley");
  const key = await writeOwnPost(user.me, user.identity, {
    text: "Look:",
    images: [
      { bytes: TAGGED.jpg.raw, alt: "a cat" },
      { bytes: IMAGES.png, alt: "" },
    ],
  });
  const raw = new Uint8Array(fs.readFileSync(path.join(user.me, key.author, key.id, "1.txt")));
  const item = await readItem(raw, key);
  assert.deepEqual([...item.files].sort(), files(user));
  assert.equal(
    new TextDecoder().decode(item.body),
    `Look:\n\n![a cat](files/${item.files[0]})\n\n![](files/${item.files[1]})\n`,
  );
  for (const name of files(user)) {
    assert.equal(fs.readFileSync(path.join(user.me, key.author, "files", name)).includes(SECRET), false);
  }
  const state = await publishState(user.me, user.keyFile);
  assert.deepEqual(state.problems, []);
  assert.equal(state.changes.filter((c) => c.what === "an image").length, 2);
  assert.ok(state.changes.some((c) => c.what === 'your post "Look: [image: a cat] [image: no description]"'));
  await publish(user.me, user.keyFile);
  assert.equal(remoteFiles(user.url, user.me).filter((f) => f.includes("/files/")).length, 2);
});

test("a post with one bad image, or too many, writes nothing", async () => {
  const user = await newUser("philLapsley");
  const good = { bytes: IMAGES.png, alt: "" };
  await assert.rejects(
    writeOwnPost(user.me, user.identity, { text: "x", images: [good, { bytes: SVG, alt: "" }] }),
    /image 2: that is not/,
  );
  await assert.rejects(writeOwnPost(user.me, user.identity, { text: "x", images: Array(5).fill(good) }), /at most 4/);
  await assert.rejects(writeOwnPost(user.me, user.identity, { title: "two\nlines", text: "x", images: [good] }));
  assert.deepEqual(files(user), [], "a post that could not be signed leaves no image behind");
  assert.deepEqual(
    fs.readdirSync(path.join(user.me, user.identity.publicKey)).filter((n) => n !== "files"),
    ["profile.txt"],
  );
});

test("removing one of two posts that share an image keeps it, and removing both deletes it", async () => {
  const user = await newUser("philLapsley");
  const pk = user.identity.publicKey;
  const images = [{ bytes: IMAGES.gif, alt: "" }];
  const one = await writeOwnPost(user.me, user.identity, { text: "one", images });
  const two = await writeOwnPost(user.me, user.identity, { text: "two", images });
  assert.equal(files(user).length, 1);
  await removeOwnItem(user.me, pk, one.id);
  assert.equal(files(user).length, 1);
  await removeOwnVersion(user.me, pk, two.id, 1);
  assert.deepEqual(files(user), []);
});

test("an edit keeps the images its text still shows, and the file stays while any version names it", async () => {
  const user = await newUser("philLapsley");
  const pk = user.identity.publicKey;
  const { id } = await writeOwnPost(user.me, user.identity, { text: "one", images: [{ bytes: IMAGES.jpg, alt: "" }] });
  const [name] = files(user);
  const read = async (version: number) =>
    readItem(new Uint8Array(fs.readFileSync(path.join(user.me, pk, id, `${version}.txt`))), {
      author: pk,
      id,
      version,
    });
  const shown = text(`better ![](files/${name}) ![](files/${"0".repeat(64)}.png)`);
  await editOwnItem(user.me, user.identity, id, { body: shown });
  assert.deepEqual((await read(2)).files, [name], "and not a file this post never had");
  await editOwnItem(user.me, user.identity, id, { body: text("no picture") });
  assert.deepEqual((await read(3)).files, []);
  await removeOwnVersion(user.me, pk, id, 1);
  assert.deepEqual(files(user), [name]);
  await removeOwnVersion(user.me, pk, id, 2);
  assert.deepEqual(files(user), []);
  assert.deepEqual((await publishState(user.me, user.keyFile)).problems, []);
});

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
