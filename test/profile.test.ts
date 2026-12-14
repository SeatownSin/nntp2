import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addOwnConnection,
  readOwnProfile,
  removeOwnConnection,
  updateOwnProfile,
  writeOwnProfile,
} from "../src/own/profile.ts";
import type { Connection } from "../src/profile.ts";
import { newUser } from "./helpers.ts";

const connection = (digit: string, others: Connection["others"] = []): Connection => ({
  publicKey: digit.repeat(64),
  type: "pull",
  location: `https://example.com/${digit}.git`,
  others,
});

test("every change to the profile keeps the rest, with headers and connection fields this code does not know", async () => {
  const { me, identity } = await newUser("brianKantor");
  const kept = connection("a", [["from-the-future", "y"]]);
  const added = connection("b");
  const others = [{ key: "from-the-future", value: "x" }];
  const updated = "2026-12-09T00:00:00Z";
  const start = { handle: "brianKantor", bio: "Hello.", connections: [kept], others };
  const changes = [
    {
      change: () => updateOwnProfile(me, identity, { handle: "brian" }),
      after: { ...start, handle: "brian" },
    },
    { change: () => updateOwnProfile(me, identity, { bio: "" }), after: { ...start, bio: "" } },
    {
      change: () => addOwnConnection(me, identity, added),
      after: { ...start, connections: [kept, added] },
    },
    {
      before: { ...start, connections: [kept, added] },
      change: () => removeOwnConnection(me, identity, added.publicKey),
      after: start,
    },
  ];
  for (const { before = start, change, after } of changes) {
    await writeOwnProfile(me, identity, { ...before, updated });
    await change();
    const {
      handle,
      bio,
      connections,
      others: headers,
      updated: time,
    } = (await readOwnProfile(me, identity.publicKey))!;
    assert.deepEqual({ handle, bio, connections, others: headers }, after);
    assert.ok(time > updated, "a reader keeps the newest profile, so each change has a new time");
  }
});
