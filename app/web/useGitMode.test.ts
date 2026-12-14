import { act } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { run } from "./testing.tsx";
import { useGitMode } from "./useGitMode.ts";

vi.mock("./api.ts");

test("it is HTTPS until it is changed, then the same everywhere and in a page opened later", () => {
  const { result } = run(() => [useGitMode(), useGitMode()] as const);
  const modes = () => result.current.map(([mode]) => mode);
  expect(modes()).toEqual(["https", "https"]);
  act(() => result.current[0][1]("cli"));
  expect(modes()).toEqual(["cli", "cli"]);
  expect(run(useGitMode).result.current[0]).toBe("cli");
  act(() => result.current[1][1]("https"));
  expect(modes()).toEqual(["https", "https"]);
});

test("something else that was kept is HTTPS", () => {
  localStorage.setItem("git-mode", "ssh");
  expect(run(useGitMode).result.current[0]).toBe("https");
});
