import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { PublishState } from "../types.ts";
import { api } from "./api.ts";
import { when } from "./common.tsx";
import { summary, SyncBar } from "./Publish.tsx";
import { BRIAN, connection, connections, MONDAY, PHIL, serve, show, TUESDAY, unpublished } from "./testing.tsx";

vi.mock("./api.ts");

const change = (n: number) => ({ path: `items/${n}`, kind: "new", what: `post ${n}` }) as const;
const PENDING = unpublished({ changes: [change(1)] });

test.each([
  [unpublished(), "Everything is published"],
  [unpublished({ unpushed: 1 }), "1 commit not pushed"],
  [unpublished({ unpushed: 2 }), "2 commits not pushed"],
  [unpublished({ changes: [change(1)], unpushed: 2 }), "1 change not published"],
  [unpublished({ changes: [change(1), change(2)] }), "2 changes not published"],
])("%j is %s", (state, words) => {
  expect(summary(state)).toBe(words);
});

/** The bar, once it knows what is not published. */
async function draw(publish: PublishState, list = connections([connection(BRIAN, "brian")])) {
  serve({ publish, connections: list });
  vi.mocked(api.refresh).mockResolvedValue(list);
  vi.mocked(api.publish).mockResolvedValue(unpublished());
  const { user } = show(<SyncBar />);
  await screen.findByTestId("publish-summary");
  return user;
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const enabled = () => ["Fetch and publish", "Fetch", "Publish"].filter((name) => !button(name).disabled);
const calls = () => ({
  publish: vi.mocked(api.publish).mock.calls.length,
  fetch: vi.mocked(api.refresh).mock.calls.length,
});

describe("the bar", () => {
  test("says what is saved and not published, and lists each file", async () => {
    await draw(unpublished({ changes: [change(1)], unpushed: 2, warnings: ["A large file."] }));
    expect(screen.getByTestId("publish-summary").textContent).toContain("1 change not published");
    const list = within(screen.getByTestId("unpublished"));
    expect(list.getByText("items/1")).toBeDefined();
    expect(list.getByText("A large file.")).toBeDefined();
    expect(list.getByText("2 commits not pushed yet.")).toBeDefined();
    expect(enabled()).toEqual(["Fetch and publish", "Fetch", "Publish"]);
  });

  test("says when you last fetched from anyone", async () => {
    const list = connections([connection(BRIAN, "brian"), connection(PHIL, "phil", { fetchedAt: TUESDAY })]);
    await draw(PENDING, list);
    expect(await screen.findByText(`Last fetched ${when(TUESDAY)}`)).toBeDefined();
    expect(screen.queryByText(`Last fetched ${when(MONDAY)}`)).toBeNull();
  });

  test("with nothing to publish, all there is to do is fetch, and nothing is asked", async () => {
    const user = await draw(unpublished(), connections());
    expect(screen.getByText("Nothing fetched yet")).toBeDefined();
    expect(screen.getByText("There is nothing to publish.")).toBeDefined();
    expect(enabled()).toEqual(["Fetch and publish", "Fetch"]);
    await user.click(button("Fetch and publish"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls()).toEqual({ publish: 0, fetch: 1 });
  });

  test("a problem is shown, and stops every publish but not a fetch", async () => {
    await draw(unpublished({ changes: [change(1)], problems: ["A secret is in the folder."] }));
    expect(screen.getByTestId("publish-summary").textContent).toContain("Something stops a publish");
    expect(within(screen.getByTestId("unpublished")).getByText("A secret is in the folder.")).toBeDefined();
    expect(enabled()).toEqual(["Fetch"]);
  });

  test("nothing can be published before it is known what would be", async () => {
    serve();
    vi.mocked(api.publishState).mockRejectedValue(new Error("not a repository"));
    show(<SyncBar />);
    expect((await screen.findByRole("alert")).textContent).toBe("not a repository");
    expect(enabled()).toEqual(["Fetch"]);
  });
});

describe("publishing", () => {
  test("asks first, with the files and the warning, and nothing happens on the way out", async () => {
    const user = await draw(PENDING);
    await user.click(button("Publish"));
    const dialog = within(screen.getByRole("dialog", { name: "Publish" }));
    expect(dialog.getByText("items/1")).toBeDefined();
    expect(dialog.getByText(/^Publishing is permanent\./)).toBeDefined();
    expect(dialog.getAllByRole("button")[0]!.textContent, "the first button gets the focus").toBe("Cancel");
    expect(calls()).toEqual({ publish: 0, fetch: 0 });
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls()).toEqual({ publish: 0, fetch: 0 });
  });

  test("happens once, on yes, and asks again the next time", async () => {
    const user = await draw(PENDING);
    vi.mocked(api.publish).mockResolvedValue(PENDING);
    await user.click(button("Publish"));
    await user.click(button("Publish now"));
    expect(screen.queryByRole("dialog"), "it closes at once").toBeNull();
    expect(calls()).toEqual({ publish: 1, fetch: 0 });
    await waitFor(() => expect(button("Publish").disabled).toBe(false));
    await user.click(button("Publish"));
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(calls().publish).toBe(1);
  });

  test("does not ask once it was told not to", async () => {
    const user = await draw(PENDING);
    vi.mocked(api.publish).mockResolvedValue(PENDING);
    await user.click(button("Publish"));
    await user.click(screen.getByRole("checkbox", { name: "Don't show this again" }));
    await user.click(button("Publish now"));
    await waitFor(() => expect(button("Publish").disabled).toBe(false));
    await user.click(button("Publish"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls()).toEqual({ publish: 2, fetch: 0 });
  });

  test("never waits for the fetch beside it, in which more could be written", async () => {
    const user = await draw(PENDING);
    vi.mocked(api.refresh).mockReturnValue(new Promise(() => undefined));
    await user.click(button("Fetch and publish"));
    expect(screen.getByRole("dialog", { name: "Fetch and publish" })).toBeDefined();
    await user.click(button("Fetch and publish now"));
    expect(calls()).toEqual({ publish: 1, fetch: 1 });
    expect(await screen.findByText("Everything is published", { exact: false })).toBeDefined();
    expect(button("Fetching…").disabled).toBe(true);
  });
});
