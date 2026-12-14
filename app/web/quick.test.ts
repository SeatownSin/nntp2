import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LIMIT } from "./quick.ts";

/** Stands in for the worker, which jsdom has none of. It answers only when a test says. */
class StandIn {
  static all: StandIn[] = [];
  onmessage?: (event: { data: unknown }) => void;
  onerror?: () => void;
  sent: string[] = [];
  stopped = false;
  constructor() {
    StandIn.all.push(this);
  }
  postMessage(text: string) {
    this.sent.push(text);
  }
  terminate() {
    this.stopped = true;
  }
  answer(data: unknown) {
    this.onmessage!({ data });
    return settle();
  }
}

const settle = () => vi.advanceTimersByTimeAsync(0);
let isQuick: (text: string) => Promise<boolean>;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("Worker", StandIn);
  StandIn.all = [];
  // Each test starts as a page that was just loaded.
  vi.resetModules();
  ({ isQuick } = await import("./quick.ts"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("texts are tried one at a time by one worker, and each only once", async () => {
  const answers = Promise.all([isQuick("a"), isQuick("b"), isQuick("a")]);
  await settle();
  const [worker] = StandIn.all;
  expect(worker!.sent, "nothing is sent before it has loaded").toEqual([]);
  await worker!.answer("ready");
  expect(worker!.sent).toEqual(["a"]);
  await worker!.answer(true);
  expect(worker!.sent).toEqual(["a", "b"]);
  await worker!.answer(false);
  expect(await answers).toEqual([true, false, true]);
  expect(StandIn.all).toHaveLength(1);
});

test("a worker that takes too long is stopped, and another tries the next text", async () => {
  const slow = isQuick("slow");
  const next = isQuick("next");
  await settle();
  await vi.advanceTimersByTimeAsync(LIMIT * 10);
  expect(StandIn.all[0]!.stopped, "loading takes as long as it takes").toBe(false);
  await StandIn.all[0]!.answer("ready");
  await vi.advanceTimersByTimeAsync(LIMIT * 2);
  expect(await slow).toBe(false);
  expect(StandIn.all[0]!.stopped).toBe(true);

  await StandIn.all[1]!.answer("ready");
  await StandIn.all[1]!.answer(true);
  expect(await next).toBe(true);
  await vi.advanceTimersByTimeAsync(LIMIT * 2);
  expect(StandIn.all[1]!.stopped, "an answer ends the wait").toBe(false);
});

test("an answer that the page was too busy to hear in time still counts", async () => {
  const answer = isQuick("a");
  await settle();
  await StandIn.all[0]!.answer("ready");
  await vi.advanceTimersByTimeAsync(LIMIT);
  await StandIn.all[0]!.answer(true);
  expect(await answer).toBe(true);
});

test("a worker that cannot start leaves the text as it is written, and the next text tries again", async () => {
  const first = isQuick("a");
  await settle();
  StandIn.all[0]!.onerror!();
  expect(await first).toBe(false);
  const second = isQuick("b");
  await settle();
  await StandIn.all[1]!.answer("ready");
  await StandIn.all[1]!.answer(true);
  expect(await second).toBe(true);
});
