/**
 * Files of every version of the format there has been still read, as the
 * newest version has them. They are in `test/formats/<version>/`, and are
 * never changed. `scripts/format-fixtures.ts` wrote them.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { isReaction, reactionEmoji } from "../src/item.ts";
import { formatRef } from "../src/ref.ts";
import { FORMAT } from "../src/signed.ts";
import { readTree } from "../src/tree.ts";

const dir = path.join(import.meta.dirname, "formats");
const versions = fs.readdirSync(dir).map(Number);

test("every version of the format has its files", () => {
  assert.deepEqual(
    versions.sort((a, b) => a - b),
    Array.from({ length: FORMAT }, (_, i) => i + 1),
    "run scripts/format-fixtures.ts once the new version is final",
  );
});

for (const version of versions) {
  test(`files in version ${version} of the format read in the newest`, async () => {
    const [author] = fs.readdirSync(path.join(dir, String(version))) as [string];
    const { profile, items, files, problems } = await readTree(path.join(dir, String(version)), author, {
      checkFiles: true,
    });
    assert.deepEqual(problems, []);
    assert.equal(profile!.format, version);
    assert.equal(profile!.handle, "facetcounter-test");
    assert.equal(profile!.bio, "I count facets.\n\nSometimes twice.\n");
    assert.deepEqual(
      profile!.connections.map((c) => [c.publicKey[0], c.alias, c.others]),
      [
        ["b", "brian", [["since", "2026"]]],
        ["c", undefined, []],
      ],
    );
    assert.deepEqual(profile!.others, [{ key: "x-unknown", value: "a header that no reader knows" }]);

    const [post, edit, reply, reaction] = items;
    assert.equal(items.length, 4);
    assert.ok(items.every((i) => i.format === version));
    const of = (id: string, n: number) => `${author}/${id.repeat(32)}/${n}`;
    assert.deepEqual(
      items.map((i) => formatRef(i.key)),
      [of("1", 1), of("1", 2), of("2", 1), of("3", 1)],
    );
    const text = (item: typeof post) => new TextDecoder().decode(item!.body);
    assert.deepEqual([post!.title, post!.files, post!.created], ["A square", files, "2026-12-14T09:01:00Z"]);
    assert.equal(text(post), `Look:\n\n![a square](files/${files[0]})\n`);
    assert.equal(text(edit), `Look closer:\n\n![a square](files/${files[0]})\n`);
    assert.deepEqual([reply!.refs.map(formatRef), text(reply)], [[of("1", 2)], "Four sides.\n"]);
    assert.ok(isReaction(reaction!));
    assert.equal(reactionEmoji(reaction!), "👍");
  });
}
