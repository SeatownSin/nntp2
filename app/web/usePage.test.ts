import { act, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { run } from "./testing.tsx";
import { PAGES, usePage } from "./usePage.ts";

vi.mock("./api.ts");

test.each([
  ["", "feed"],
  [PAGES.feed, "feed"],
  [PAGES.profile, "profile"],
  [PAGES.preferences, "preferences"],
  ["#/nowhere", "feed"],
])("the address %j is the page %s", (hash, page) => {
  history.replaceState(null, "", `/${hash}`);
  expect(run(usePage).result.current).toBe(page);
});

test("the page follows the address, also back", async () => {
  const { result } = run(usePage);
  act(() => {
    location.hash = PAGES.profile;
  });
  await waitFor(() => expect(result.current).toBe("profile"));
  act(() => history.back());
  await waitFor(() => expect(result.current).toBe("feed"));
});
