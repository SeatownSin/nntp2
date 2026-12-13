import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { Connections } from "../types.ts";
import { api } from "./api.ts";
import { ConnectionsBar } from "./Connections.tsx";
import { BRIAN, connection, connections, PHIL, serve, show } from "./testing.tsx";

vi.mock("./api.ts");

const brian = connection(BRIAN, "brian");
const phil = connection(PHIL, "phil");

/** The bar, once the connections are read, with those in `chosen` filtering the feed. */
async function draw(list: Connections, chosen: Connections["connections"] = []) {
  serve({ connections: list });
  const toggle = vi.fn();
  const { user } = show(<ConnectionsBar filter={{ chosen, toggle, clear: vi.fn() }} />);
  await waitFor(() =>
    expect(screen.queryAllByTestId("connection-row").length + screen.queryAllByText(/^No connections/).length).not.toBe(
      0,
    ),
  );
  return { user, toggle };
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

describe("the list", () => {
  test("a warning is beside its connection and is no error for the page", async () => {
    await draw(connections([{ ...brian, warnings: ["could not reach them"] }, phil]));
    const [first, second] = screen.getAllByTestId("connection-row");
    expect(within(first!).getByRole("button", { name: "brian" })).toBeDefined();
    expect(within(first!).getByText("could not reach them")).toBeDefined();
    expect(within(second!).getByRole("button", { name: "phil" })).toBeDefined();
    expect(within(second!).queryByText("could not reach them")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("a stray is a name and nothing to press", async () => {
    await draw(connections([], ["old-phil"]));
    expect(screen.getByRole("heading", { name: "Not in your profile" })).toBeDefined();
    expect(screen.getByRole("listitem").textContent).toBe("old-phil");
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Add connection"]);
  });

  test("without strays there is no word of them", async () => {
    await draw(connections([brian]));
    expect(screen.queryByText("Not in your profile")).toBeNull();
  });

  test("pressing a connection chooses it, and a chosen one is pressed", async () => {
    const { user, toggle } = await draw(connections([brian, phil]), [phil]);
    expect(button("brian").getAttribute("aria-pressed")).toBe("false");
    expect(button("phil").getAttribute("aria-pressed")).toBe("true");
    await user.click(button("brian"));
    expect(toggle).toHaveBeenCalledExactlyOnceWith(BRIAN);
  });
});

describe("the details", () => {
  const claimed = {
    publicKey: BRIAN,
    handle: "brianKantor",
    updated: "",
    connections: [],
    bio: "I route.",
    others: [],
  };

  test("show the whole key, and what they call themselves as their claim", async () => {
    const { user } = await draw(connections([{ ...brian, profile: claimed }]));
    await user.click(button("Details of brian"));
    const dialog = within(screen.getByRole("dialog", { name: "brian" }));
    expect(dialog.getByText(BRIAN)).toBeDefined();
    expect(dialog.getByText("Calls themselves brianKantor")).toBeDefined();
    expect(dialog.getByText("I route.")).toBeDefined();
    await user.click(dialog.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test('"Disconnect" asks first, then says what may remain', async () => {
    const { user } = await draw(connections([brian, phil]));
    vi.mocked(api.disconnect).mockResolvedValue(connections([phil]));
    await user.click(button("Details of brian"));
    await user.click(button("Disconnect"));
    expect(screen.getByRole("dialog", { name: "Disconnect from brian?" })).toBeDefined();
    expect(api.disconnect).not.toHaveBeenCalled();
    await user.click(button("Cancel"));
    expect(screen.getByRole("dialog", { name: "brian" })).toBeDefined();

    await user.click(button("Disconnect"));
    await user.click(button("Disconnect"));
    expect(api.disconnect).toHaveBeenCalledExactlyOnceWith(BRIAN);
    expect((await screen.findByRole("status")).textContent).toMatch(
      /^Removed brian from your profile\. .*copies of that profile may remain\./,
    );
    expect(screen.getAllByTestId("connection-row")).toHaveLength(1);
  });

  test("a disconnect that is refused leaves the connection and says nothing was removed", async () => {
    const { user } = await draw(connections([brian]));
    vi.mocked(api.disconnect).mockRejectedValue(new Error("refused"));
    await user.click(button("Details of brian"));
    await user.click(button("Disconnect"));
    await user.click(button("Disconnect"));
    await waitFor(() => expect(api.disconnect).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/^Removed/)).toBeNull();
    expect(screen.getAllByTestId("connection-row")).toHaveLength(1);
  });
});

describe("adding one", () => {
  const LOCATION = phil.connection.location;
  const LINE = `connection: key=${PHIL} type=pull location=${LOCATION} alias=phil`;
  const box = (label: string | RegExp) => screen.getByLabelText<HTMLInputElement>(label);
  const CONNECTION = "Connection";

  async function open() {
    const { user } = await draw(connections());
    await user.click(button("Add connection"));
    const dialog = within(screen.getByRole("dialog", { name: "Add connection" }));
    return { user, submit: () => user.click(dialog.getByRole("button", { name: "Add connection" })), dialog };
  }

  test("a pasted line fills the boxes, and a box changes the line", async () => {
    const { user } = await open();
    await user.click(box(CONNECTION));
    await user.paste(LINE);
    expect([box(/^Location/).value, box(/^Alias/).value, box(/^Their public key/).value]).toEqual([
      LOCATION,
      "phil",
      PHIL,
    ]);
    await user.type(box(/^Alias/), "Lapsley");
    expect(box(CONNECTION).value).toBe(LINE.replace("alias=phil", "alias=philLapsley"));
    await user.clear(box(/^Their public key/));
    expect(box(CONNECTION).value).toBe(`connection: type=pull location=${LOCATION} alias=philLapsley`);
  });

  test("a line that is wrong says why and cannot be sent", async () => {
    const { user, dialog } = await open();
    await user.click(box(CONNECTION));
    await user.paste(`key=short location=${LOCATION}`);
    expect(dialog.getByRole("status").textContent).toBe("The public key must be 64 lowercase hex characters.");
    expect(dialog.getByRole<HTMLButtonElement>("button", { name: "Add connection" }).disabled).toBe(true);
  });

  test("it sends the fields, and shows the key to check once they are added", async () => {
    const { user, submit } = await open();
    vi.mocked(api.connect).mockResolvedValue(connections([phil]));
    await user.click(box(CONNECTION));
    await user.paste(LINE);
    await submit();
    expect(api.connect).toHaveBeenCalledExactlyOnceWith({ location: LOCATION, alias: "phil", key: PHIL });
    expect((await screen.findByTestId("added-key")).textContent).toBe(PHIL);
    expect(screen.getByRole("dialog", { name: "Added phil" })).toBeDefined();
    await user.click(button("OK"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("a refusal is shown, and what was typed is kept to correct", async () => {
    const { user, submit } = await open();
    vi.mocked(api.connect).mockRejectedValue(new Error("no profile there"));
    await user.type(box(/^Location/), LOCATION);
    await submit();
    expect(api.connect, "only what was given").toHaveBeenCalledWith({ location: LOCATION });
    expect((await screen.findByRole("alert")).textContent).toBe("no profile there");
    expect(box(/^Location/).value).toBe(LOCATION);
  });
});
