import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { checkImage, cleanImage, filesIn, ImageError, imageMarkdown, MAX_IMAGE_BYTES } from "../src/image.ts";
import { IMAGES, SECRET, SVG, TAGGED } from "./images.ts";

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const holds = (bytes: Uint8Array, text: string) => Buffer.from(bytes).includes(text);

for (const [kind, { raw, clean }] of Object.entries(TAGGED)) {
  test(`a ${kind} keeps its picture, rotation and colors, and nothing about where it was taken`, async () => {
    assert.ok(holds(raw, SECRET));
    const made = await cleanImage(raw);
    assert.equal(holds(made.bytes, SECRET), false);
    // Every byte of the picture is as it was, so every pixel is.
    assert.deepEqual(Buffer.from(made.bytes), Buffer.from(clean));
    assert.equal(made.name, `${sha(made.bytes)}.${kind}`);
    await checkImage(made.name, made.bytes);
    assert.deepEqual(await cleanImage(made.bytes), made, "cleaning again changes nothing");
  });
}

test("an image with nothing to remove is not changed", async () => {
  for (const [name, bytes] of Object.entries(IMAGES)) {
    assert.deepEqual(Buffer.from((await cleanImage(bytes)).bytes), Buffer.from(bytes), name);
  }
});

test("an image cut off anywhere is refused", async () => {
  for (const [name, bytes] of Object.entries(IMAGES)) {
    for (let n = 0; n < bytes.length; n++) {
      await assert.rejects(cleanImage(bytes.slice(0, n)), ImageError, `${name} cut to ${n} bytes`);
    }
  }
});

test("a damaged image is cleaned or refused, and never crashes or hangs", async () => {
  for (const bytes of [...Object.values(IMAGES), ...Object.values(TAGGED).map((t) => t.raw)]) {
    for (let i = 0; i < bytes.length; i++) {
      for (const value of [0x00, 0xff, bytes[i]! ^ 0x80]) {
        const bad = bytes.slice();
        bad[i] = value;
        await cleanImage(bad).catch((e: unknown) => assert.ok(e instanceof ImageError, String(e)));
      }
    }
  }
});

test("an SVG and other files are refused", async () => {
  for (const bytes of [SVG, new Uint8Array(0), new TextEncoder().encode("hello, this is text"), new Uint8Array(1000)]) {
    await assert.rejects(cleanImage(bytes), /not a JPEG, PNG, GIF or WebP/);
  }
});

test("an image over the limit is refused", async () => {
  // A segment of color profile, repeated until the picture is too large.
  const segment = new Uint8Array(65_000);
  segment.set([0xff, 0xe2, (segment.length - 2) >> 8, (segment.length - 2) & 0xff]);
  segment.set(new TextEncoder().encode("ICC_PROFILE\0"), 4);
  const count = Math.ceil(MAX_IMAGE_BYTES / segment.length);
  const big = Buffer.concat([
    IMAGES.jpg.subarray(0, 20),
    ...Array<Uint8Array>(count).fill(segment),
    IMAGES.jpg.subarray(20),
  ]);
  await assert.rejects(cleanImage(new Uint8Array(big)), /at most 5 MB, and this one is 5\.1 MB/);
});

test("a file must be what its name says", async () => {
  const name = `${sha(IMAGES.png)}.png`;
  await checkImage(name, IMAGES.png);
  const changed = IMAGES.png.slice();
  changed[60]! ^= 1;
  await assert.rejects(checkImage(name, changed), /do not match/);
  await assert.rejects(checkImage(`${sha(IMAGES.png)}.jpg`, IMAGES.png), /not the kind/);
  await assert.rejects(checkImage(`${sha(SVG)}.png`, SVG), /not the kind/);
  await assert.rejects(checkImage(`../${name}`, IMAGES.png), /no file by this name/);
});

test("an image's Markdown names its file, whatever is in the description", () => {
  const name = `${"a".repeat(64)}.jpg`;
  assert.equal(imageMarkdown(name, " a\ncat "), `![a cat](files/${name})`);
  assert.equal(imageMarkdown(name, "x](y)"), `![x\\](y)](files/${name})`);
  assert.deepEqual(filesIn(`${imageMarkdown(name, "one")} ${imageMarkdown(name, "two")} files/nope.jpg`), [name]);
});
