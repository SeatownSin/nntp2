import assert from "node:assert/strict";
import { test } from "node:test";
import { everyVersion, versionOf } from "../app/web/itemKey.ts";
import type { ItemView } from "../src/views.ts";

test("an item's key is its version after what every version of it shares", () => {
  const item = { key: "brian/1/12" } as ItemView;
  assert.equal(everyVersion(item), "brian/1");
  assert.equal(versionOf(item), 12);
});
