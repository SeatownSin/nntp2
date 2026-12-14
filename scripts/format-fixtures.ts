/**
 * Writes `test/formats/<version>/`: one user's tree as this version of the
 * format has it. Run it once for each new version of the format, when that
 * version is final, and commit what it wrote. A later nntp2 must always be
 * able to read it, so it is never written again.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { cleanImage, imageMarkdown } from "../src/image.ts";
import { type NewItem, REACTION_TYPE, writeItem } from "../src/item.ts";
import { loadIdentity } from "../src/keys.ts";
import { writeProfile } from "../src/profile.ts";
import { FORMAT } from "../src/signed.ts";
import { IMAGES } from "../test/images.ts";

/** Not a secret: the key of test 1 in RFC 8032, which is in `test/signing.test.ts` too. */
const identity = await loadIdentity("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60");

const dir = path.join(import.meta.dirname, "../test/formats", String(FORMAT));
await fs.mkdir(path.dirname(dir), { recursive: true });
// Fails if it is there.
await fs.mkdir(dir);

async function save(file: string, bytes: Uint8Array): Promise<void> {
  const to = path.join(dir, identity.publicKey, file);
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.writeFile(to, bytes, { flag: "wx" });
}

await save(
  "profile.txt",
  await writeProfile(identity, {
    handle: "facetcounter-test",
    updated: "2026-12-14T09:00:00Z",
    bio: "I count facets.\n\nSometimes twice.\n",
    connections: [
      {
        publicKey: "b".repeat(64),
        type: "pull",
        location: "https://example.com/brianKantor-nntp2.git",
        handle: "brianKantor",
        alias: "brian",
        others: [["since", "2026"]],
      },
      { publicKey: "c".repeat(64), type: "pull", location: "git@example.com:philLapsley-nntp2.git", others: [] },
    ],
    others: [{ key: "x-unknown", value: "a header that no reader knows" }],
  }),
);

const text = (s: string) => new TextEncoder().encode(s);
const { name, bytes } = await cleanImage(IMAGES.png);
await save(`files/${name}`, bytes);

const post = { author: identity.publicKey, id: "1".repeat(32) };
const items: (NewItem & { id: string })[] = [
  {
    id: post.id,
    created: "2026-12-14T09:01:00Z",
    title: "A square",
    files: [name],
    body: text(`Look:\n\n${imageMarkdown(name, "a square")}\n`),
  },
  {
    id: post.id,
    version: 2,
    created: "2026-12-14T09:02:00Z",
    title: "A square",
    files: [name],
    body: text(`Look closer:\n\n${imageMarkdown(name, "a square")}\n`),
  },
  { id: "2".repeat(32), created: "2026-12-14T09:03:00Z", refs: [{ ...post, version: 2 }], body: text("Four sides.\n") },
  { id: "3".repeat(32), created: "2026-12-14T09:04:00Z", type: REACTION_TYPE, refs: [post], body: text("👍") },
];
for (const item of items) await save(`${item.id}/${item.version ?? 1}.txt`, (await writeItem(identity, item)).raw);
console.log(`wrote ${dir}`);
