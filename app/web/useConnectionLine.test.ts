import { act } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { BRIAN, PHIL, run } from "./testing.tsx";
import { useConnectionLine } from "./useConnectionLine.ts";

vi.mock("./api.ts");

const LOCATION = "https://github.com/philLapsley/philLapsley-nntp2.git";
const ELSEWHERE = "https://example.com/phil.git";
const found = { location: LOCATION, publicKey: PHIL, handle: "phil" };

function start() {
  const { result } = run(useConnectionLine);
  const fields = () => [result.current.location, result.current.name, result.current.key];
  return { result, fields };
}

test("what was filled in goes with its location, and what the user gave stays", () => {
  const { result, fields } = start();
  act(() => result.current.setLocation(LOCATION));
  act(() => result.current.fill(found));
  expect(fields()).toEqual([LOCATION, "phil", PHIL]);
  act(() => result.current.setLocation(ELSEWHERE));
  expect(fields()).toEqual([ELSEWHERE, "", ""]);

  act(() => result.current.setKey(BRIAN));
  act(() => result.current.setName("Phil"));
  act(() => result.current.setLocation(LOCATION));
  act(() => result.current.fill(found));
  expect(fields(), "a key that differs is for the server to refuse").toEqual([LOCATION, "Phil", BRIAN]);
});

test("nothing is filled in for another location", () => {
  const { result, fields } = start();
  act(() => result.current.setLocation(ELSEWHERE));
  act(() => result.current.fill(found));
  expect(fields()).toEqual([ELSEWHERE, "", ""]);
});

test("a name that is the handle is no alias, and an emptied one shows again with a new line", () => {
  const { result } = start();
  act(() => result.current.setLine(`connection: type=pull location=${LOCATION} handle=phil`));
  act(() => result.current.setName("Phil"));
  expect(result.current.line).toContain("alias=Phil");
  act(() => result.current.setName("phil"));
  expect(result.current.line).not.toContain("alias");
  act(() => result.current.setName(""));
  expect(result.current.name).toBe("");
  act(() => result.current.setLine(`location=${LOCATION}`));
  expect(result.current.name).toBe("philLapsley");
  act(() => result.current.setName(".bad"));
  expect(result.current.problem).toMatch(/display name/);
});
