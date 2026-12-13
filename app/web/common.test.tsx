import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Dialog, ErrorText, PublicKey, when } from "./common.tsx";
import { BRIAN, show } from "./testing.tsx";

vi.mock("./api.ts");

test("a time is shown in the reader's own time zone, whichever it was written in", () => {
  expect(when("2026-12-07T10:00:00Z")).toBe(when("2026-12-07T12:00:00+02:00"));
  expect(when("2026-12-07T10:00:00Z")).not.toBe(when("2026-12-07T11:00:00Z"));
  expect(when("2026-06-15T12:00:00Z")).toContain("2026");
});

test("an error is an alert, and no error is nothing", () => {
  const { rerender } = show(<ErrorText error={new Error("it broke")} />);
  expect(screen.getByRole("alert").textContent).toBe("it broke");
  rerender(<ErrorText error={null} />);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a public key is shown short, with the whole key on hover", () => {
  show(<PublicKey id={BRIAN} />);
  expect(screen.getByTitle(BRIAN).textContent).toBe("bbbbbbbb…bbbb");
});

test("a dialog is open and named by its title, and says when the browser closes it", async () => {
  const onClose = vi.fn();
  show(
    <Dialog title="Publish" onClose={onClose}>
      <p>Everything?</p>
    </Dialog>,
  );
  const dialog = screen.getByRole<HTMLDialogElement>("dialog", { name: "Publish" });
  expect(dialog.open).toBe(true);
  // Strict mode closes it and opens it again. The event that comes late from that is not the user's.
  fireEvent(dialog, new Event("close"));
  expect(onClose).not.toHaveBeenCalled();
  // What Escape does in a browser.
  dialog.close();
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});
