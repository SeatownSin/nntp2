import { act, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { Status } from "../types.ts";
import { useStatus } from "./queries.ts";
import { BRIAN, ME, run, serve, status } from "./testing.tsx";
import { useAskBeforePublishing } from "./useAskBeforePublishing.ts";

vi.mock("./api.ts");

function useAsk() {
  const [ask, setAsk] = useAskBeforePublishing("public");
  // Two components use the choice: the profile page and the bar that publishes.
  const [elsewhere] = useAskBeforePublishing("public");
  const [askPrivate, setAskPrivate] = useAskBeforePublishing("private");
  return { ask, setAsk, elsewhere, askPrivate, setAskPrivate, known: useStatus().data !== undefined };
}

/** The choice, in a page opened by whoever `who` says. */
async function ask(who: Status = status()) {
  serve({ status: who });
  const { result } = run(useAsk);
  await waitFor(() => expect(result.current.known).toBe(true));
  return result;
}

test("it asks until it is told not to, and then everywhere and in a page opened later", async () => {
  const first = await ask();
  expect(first.current.ask).toBe(true);
  act(() => first.current.setAsk(false));
  expect(first.current).toMatchObject({ ask: false, elsewhere: false });
  expect((await ask()).current.ask).toBe(false);

  act(() => first.current.setAsk(true));
  expect(first.current).toMatchObject({ ask: true, elsewhere: true });
  expect((await ask()).current.ask).toBe(true);
});

test("the choice is for one identity on one branch", async () => {
  const trial = await ask(status({ branch: "try-1" }));
  act(() => trial.current.setAsk(false));
  expect((await ask(status({ branch: "try-1" }))).current.ask).toBe(false);
  expect((await ask(status())).current.ask, "the default branch").toBe(true);
  expect((await ask(status({ branch: "try-2" }))).current.ask, "another branch").toBe(true);
  expect((await ask(status({ branch: "try-1", publicKey: BRIAN }))).current.ask, "another identity").toBe(true);
});

test("a choice made in another tab shows here", async () => {
  const here = await ask();
  act(() => here.current.setAsk(false));
  act(() => {
    // Another tab turns the question on again, and the browser tells this one.
    localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage"));
  });
  expect(here.current.ask).toBe(true);
});

test("the two questions are apart, and a choice made when there was one is about public posts", async () => {
  localStorage.setItem(`publish-without-asking ${ME} `, "yes");
  const both = await ask();
  expect(both.current).toMatchObject({ ask: false, askPrivate: true });
  act(() => both.current.setAskPrivate(false));
  act(() => both.current.setAsk(true));
  expect(both.current).toMatchObject({ ask: true, askPrivate: false });
});
