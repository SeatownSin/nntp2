import { act, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { run } from "./testing.tsx";
import { useCopy } from "./useCopy.ts";

vi.mock("./api.ts");

const writeText = vi.fn<(text: string) => Promise<void>>();
beforeEach(() => vi.stubGlobal("navigator", { clipboard: { writeText } }));
afterEach(() => vi.unstubAllGlobals());

test("says whether the browser allowed the copy", async () => {
  const { result } = run(() => useCopy("a line"));
  expect(result.current.result).toBeUndefined();
  writeText.mockResolvedValue();
  act(() => result.current.copy());
  await waitFor(() => expect(result.current.result).toBe("copied"));
  expect(writeText).toHaveBeenCalledWith("a line");
  writeText.mockRejectedValue(new Error("not allowed"));
  act(() => result.current.copy());
  await waitFor(() => expect(result.current.result).toBe("failed"));
});

test("says nothing of a text that has changed since", async () => {
  let text = "one";
  const { result, rerender } = run(() => useCopy(text));
  writeText.mockResolvedValue();
  act(() => result.current.copy());
  await waitFor(() => expect(result.current.result).toBe("copied"));
  text = "two";
  rerender();
  expect(result.current.result).toBeUndefined();
});
