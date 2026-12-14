import { act, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { FoundConnections } from "../types.ts";
import { api } from "./api.ts";
import { BRIAN, PHIL, run } from "./testing.tsx";
import { useFindConnection } from "./useFindConnection.ts";

vi.mock("./api.ts");

const LOCATION = "https://github.com/philLapsley/philLapsley-nntp2.git";
const phil = { location: LOCATION, publicKey: PHIL, handle: "philLapsley" };
const brian = { location: "https://github.com/philLapsley/brianKantor-nntp2.git", publicKey: BRIAN };

/** Types `text` and starts looking. */
function look(text: string) {
  const [onLocation, onFound, onLine] = [vi.fn(), vi.fn(), vi.fn()];
  const { result } = run(() => useFindConnection({ location: "", onLocation, onFound, onLine }));
  act(() => result.current.setText(text));
  act(() => result.current.start());
  return { result, onLocation, onFound, onLine };
}

test("an address is filled in at once, and what is there once it is read", async () => {
  const answer = Promise.withResolvers<FoundConnections>();
  vi.mocked(api.find).mockReturnValue(answer.promise);
  const { result, onLocation, onFound } = look(" https://github.com/philLapsley/philLapsley-nntp2 ");
  expect(onLocation).toHaveBeenCalledExactlyOnceWith(LOCATION);
  await waitFor(() => expect(result.current.looking).toBe(true));
  expect(onFound).not.toHaveBeenCalled();
  answer.resolve({ found: [phil] });
  await waitFor(() => expect(onFound).toHaveBeenCalledTimes(1));
  expect(onFound.mock.lastCall![0]).toEqual(phil);
  expect(onLocation, "the user may have changed it by now").toHaveBeenCalledTimes(1);
  await waitFor(() => expect(result.current.looking).toBe(false));
});

test("the only one that an account has is chosen", async () => {
  vi.mocked(api.find).mockResolvedValue({ account: "philLapsley", found: [phil] });
  const { onLocation, onFound } = look(" philLapsley ");
  expect(onLocation, "a username says no location").not.toHaveBeenCalled();
  await waitFor(() => expect(onFound).toHaveBeenCalledExactlyOnceWith(phil));
  expect(onLocation).toHaveBeenCalledExactlyOnceWith(LOCATION);
  expect(api.find).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ who: "philLapsley" }));
});

test("with several, none is chosen until the user chooses", async () => {
  vi.mocked(api.find).mockResolvedValue({ account: "philLapsley", found: [phil, brian] });
  const { result, onLocation, onFound } = look("philLapsley");
  await waitFor(() => expect(result.current.result?.found).toHaveLength(2));
  expect(onLocation).not.toHaveBeenCalled();
  expect(onFound).not.toHaveBeenCalled();
  act(() => result.current.choose(brian));
  expect(onLocation).toHaveBeenCalledExactlyOnceWith(brian.location);
  expect(onFound).toHaveBeenCalledExactlyOnceWith(brian);
});

test("a connection line is handed over, and nothing is looked for", () => {
  const line = `connection: type=pull location=${LOCATION}`;
  const { result, onLine, onLocation } = look(line);
  expect(onLine).toHaveBeenCalledExactlyOnceWith(line);
  expect(result.current.text).toBe("");
  expect(onLocation).not.toHaveBeenCalled();
  expect(api.find).not.toHaveBeenCalled();
});

test("a search that fails says why, and keeps what was typed", async () => {
  vi.mocked(api.find).mockRejectedValue(new Error("no network"));
  const { result, onFound } = look("philLapsley");
  await waitFor(() => expect(result.current.error?.message).toBe("no network"));
  expect(result.current.text).toBe("philLapsley");
  expect(onFound).not.toHaveBeenCalled();
});
