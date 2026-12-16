import { act } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "./api.ts";
import { reload } from "./reload.ts";
import { MONDAY, run, serve, server, TUESDAY } from "./testing.tsx";
import { PATIENCE, useRestart } from "./useRestart.ts";

vi.mock("./api.ts");
vi.mock("./reload.ts");

beforeEach(() => {
  vi.useFakeTimers();
  serve();
});
afterEach(() => vi.useRealTimers());

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

test("with no restart going on, the server is asked once and the page stays", async () => {
  const { result } = run(() => useRestart(undefined));
  await pass(PATIENCE * 2);
  expect(result.current).toBe("no");
  expect(api.server).toHaveBeenCalledTimes(1);
  expect(reload).not.toHaveBeenCalled();
});

test("it asks until another server answers, whatever fails before that, and then loads the page again", async () => {
  const { result } = run(() => useRestart(MONDAY));
  await pass(1000);
  expect(result.current, "the old server still answers").toBe("waiting");
  vi.mocked(api.server).mockRejectedValue(new Error("no server"));
  await pass(5000);
  expect(result.current).toBe("waiting");
  expect(reload).not.toHaveBeenCalled();
  vi.mocked(api.server).mockResolvedValue(server({ startedAt: TUESDAY }));
  await pass(1000);
  expect(reload).toHaveBeenCalled();
});

test("after a minute it stops asking", async () => {
  vi.mocked(api.server).mockRejectedValue(new Error("no server"));
  const { result } = run(() => useRestart(MONDAY));
  await pass(PATIENCE - 1000);
  expect(result.current).toBe("waiting");
  await pass(2000);
  expect(result.current).toBe("late");
  const asked = vi.mocked(api.server).mock.calls.length;
  await pass(PATIENCE);
  expect(api.server).toHaveBeenCalledTimes(asked);
  expect(reload).not.toHaveBeenCalled();
});
