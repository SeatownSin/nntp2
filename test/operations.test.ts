import assert from "node:assert/strict";
import { test } from "node:test";
import { type Operation, withOperation } from "../app/web/operations.ts";

const op = (id: number, state: Operation["state"]): Operation => ({ id, state, text: `${id} ${state}`, at: id });

/** The texts after each of `steps`, in order. */
const after = (...steps: Operation[]) => steps.reduce<readonly Operation[]>(withOperation, []).map((o) => o.text);

test("what is running comes first, then the latest result", () => {
  assert.deepEqual(after(op(1, "running"), op(2, "running"), op(2, "done")), ["1 running", "2 done"]);
  assert.deepEqual(after(op(1, "running"), op(2, "running"), op(2, "done"), op(1, "failed")), ["1 failed", "2 done"]);
});

test("three are kept, and one that is running is never dropped", () => {
  const done = [1, 2, 3, 4].map((id) => op(id, "done"));
  assert.deepEqual(after(...done), ["4 done", "3 done", "2 done"]);
  const running = [5, 6, 7, 8].map((id) => op(id, "running"));
  assert.deepEqual(after(...done, ...running), ["8 running", "7 running", "6 running", "5 running"]);
});
