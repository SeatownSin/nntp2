import { screen, waitFor } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { api } from "./api.ts";
import { base, parent, Profile, Setup } from "./Profile.tsx";
import { useStatus } from "./queries.ts";
import { ME, serve, show, status, unready } from "./testing.tsx";

vi.mock("./api.ts");

test("the directory and the last name of a path", () => {
  expect([parent("/home/facet/me"), base("/home/facet/me")]).toEqual(["/home/facet", "me"]);
  expect([parent("/me"), base("/me")]).toEqual(["/", "me"]);
});

describe("setting up", () => {
  const step = (container: HTMLElement) => container.querySelector(".steps .now")!.textContent;

  test("without a repository, it asks for one to clone", async () => {
    serve({ status: unready("no-repo") });
    const { user, container } = show(<Setup status={unready("no-repo")} />);
    expect(step(container)).toBe("Content repository");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Clone your content repository");
    expect(container.querySelector("pre")!.textContent, "the command starts where it has to run").toMatch(
      /^cd \/home\/facet\/nntp2\ngit clone \S+ me$/,
    );

    vi.mocked(api.init).mockRejectedValue(new Error("no such repository"));
    await user.type(screen.getByLabelText("Git URL"), "https://example.com/me.git");
    await user.click(screen.getByRole("button", { name: "Clone" }));
    expect(api.init).toHaveBeenCalledWith("https://example.com/me.git");
    expect((await screen.findByRole("alert")).textContent).toBe("no such repository");
  });

  test("without a key, it offers a new one or says where to copy one", async () => {
    serve({ status: unready("no-key") });
    const { user, container } = show(<Setup status={unready("no-key")} />);
    expect(step(container)).toBe("Key");
    expect(container.querySelector("pre")!.textContent).toBe(
      "cd /home/facet/keys\ncp <your backup> nntp2.key\nchmod 600 nntp2.key",
    );
    expect(screen.queryByRole("textbox"), "a key is never typed into the page").toBeNull();

    vi.mocked(api.keygen).mockResolvedValue(unready("no-profile"));
    await user.click(screen.getByRole("button", { name: "Create a new identity" }));
    expect(api.keygen).toHaveBeenCalledTimes(1);
  });

  test("without a profile, it asks for a handle, and there is nothing to cancel to", async () => {
    const { user, container } = show(<Setup status={unready("no-profile")} />);
    expect(step(container)).toBe("Profile");
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Sign and save" }));
    expect(api.profile, "a handle is required").not.toHaveBeenCalled();
    vi.mocked(api.profile).mockResolvedValue(status());
    await user.type(screen.getByLabelText("Handle"), "facetcounter-test");
    await user.click(screen.getByRole("button", { name: "Sign and save" }));
    expect(api.profile).toHaveBeenCalledWith({ handle: "facetcounter-test", bio: "" });
  });

  test('"Check again" reads the disk again', async () => {
    serve({ status: unready("no-repo") });
    function Page() {
      const { data } = useStatus();
      return data === undefined ? null : <Setup status={data} />;
    }
    const { user } = show(<Page />);
    await screen.findByRole("heading", { name: "Clone your content repository" });
    serve({ status: unready("no-key") });
    await user.click(screen.getByRole("button", { name: "Check again" }));
    expect(await screen.findByRole("heading", { name: "Set up your key" })).toBeDefined();
  });
});

describe("your profile", () => {
  const draw = (change: Parameters<typeof status>[0] = {}) => {
    serve();
    return show(<Profile status={status(change)} />);
  };

  test("shows who you are", () => {
    draw({ profile: { ...status().profile!, bio: "I count facets." } });
    expect(screen.getByRole("heading", { name: "facetcounter-test" })).toBeDefined();
    expect(screen.getByText("I count facets.")).toBeDefined();
    expect(screen.getByText(ME)).toBeDefined();
    expect(screen.getByRole("link", { name: "Back to the feed" }).getAttribute("href")).toBe("#/");
  });

  test("an edit starts from what is there, and closes once it is saved", async () => {
    const { user } = draw({ profile: { ...status().profile!, bio: "I count" } });
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText<HTMLInputElement>("Handle").value).toBe("facetcounter-test");

    vi.mocked(api.profile).mockRejectedValue(new Error("the disk is full"));
    await user.type(screen.getByLabelText("About you"), " facets.");
    await user.click(screen.getByRole("button", { name: "Sign and save" }));
    expect((await screen.findByRole("alert")).textContent).toBe("the disk is full");
    expect(screen.getByLabelText<HTMLTextAreaElement>("About you").value, "a refused edit is kept").toBe(
      "I count facets.",
    );

    vi.mocked(api.profile).mockResolvedValue(status());
    await user.click(screen.getByRole("button", { name: "Sign and save" }));
    await waitFor(() => expect(screen.queryByLabelText("Handle")).toBeNull());
    expect(api.profile).toHaveBeenLastCalledWith({ handle: "facetcounter-test", bio: "I count facets." });
  });

  const LINE = `connection: key=${ME} type=pull location=https://github.com/facetcounter-test/facetcounter-test-nntp2.git handle=facetcounter-test`;

  test("your connection info is copied as a connection line", async () => {
    const { user } = draw();
    await user.click(screen.getByRole("button", { name: "Copy my connection info" }));
    expect(await screen.findByText(/^Copied\./)).toBeDefined();
    expect(await navigator.clipboard.readText()).toBe(LINE);
  });

  test("the line is shown when the browser does not allow the copy", async () => {
    const { user } = draw();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("not allowed"));
    await user.click(screen.getByRole("button", { name: "Copy my connection info" }));
    expect(await screen.findByText(LINE)).toBeDefined();
    expect(screen.queryByText(/^Copied\./)).toBeNull();
  });

  test("with no origin there is nothing to copy, and it says why", () => {
    const { stage, meDir, keyFile, profile } = status();
    serve();
    show(<Profile status={{ stage, meDir, keyFile, profile: profile! }} />);
    expect(screen.queryByRole("button", { name: "Copy my connection info" })).toBeNull();
    expect(screen.getByText(/so no one can add you as a connection yet/)).toBeDefined();
  });

  test("the question before publishing can be turned off and on", async () => {
    const { user } = draw();
    const box = screen.getByRole<HTMLInputElement>("checkbox", { name: /^Ask before publishing/ });
    expect(box.checked).toBe(true);
    await user.click(box);
    expect(box.checked).toBe(false);
    await user.click(box);
    expect(box.checked).toBe(true);
  });
});
