/**
 * What the tests of the front end share: a page with a cache of its own, the
 * server's answers, and the people and content in them.
 *
 * A test file that imports this also has `vi.mock("./api.ts")`, so that no
 * test reaches a real server.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, vi } from "vitest";
import type {
  Connections,
  ConnectionView,
  Feed,
  ItemView,
  PublishState,
  ReactionView,
  Signed,
  Status,
  ThreadView,
} from "../types.ts";
import { api } from "./api.ts";
import { createClient } from "./client.ts";
import { mutationCache } from "./operations.ts";

if (!vi.isMockFunction(api.status)) throw new Error('a test of the front end needs vi.mock("./api.ts")');

// jsdom has no modal dialogs. These open and close one, and leave out what only a browser can show: the focus.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  setTimeout(() => this.dispatchEvent(new Event("close")));
};

// Vitest's own cannot read the blobs of this version of jsdom. Nothing loads the address.
let lastUrl = 0;
URL.createObjectURL = () => `blob:test/${++lastUrl}`;
URL.revokeObjectURL = () => undefined;

afterEach(() => {
  localStorage.clear();
  history.replaceState(null, "", "/");
});

/** The public keys of `facetcounter-test`, who is the user, `brianKantor` and `philLapsley`. */
export const ME = "f".repeat(64);
export const BRIAN = "b".repeat(64);
export const PHIL = "c".repeat(64);

export const MONDAY = "2026-12-07T10:00:00.000Z";
export const TUESDAY = "2026-12-08T10:00:00.000Z";

export const status = (change: Partial<Status> = {}): Status => ({
  stage: "ready",
  meDir: "/home/facet/nntp2/me",
  keyFile: "/home/facet/keys/nntp2.key",
  publicKey: ME,
  profile: {
    publicKey: ME,
    handle: "facetcounter-test",
    updated: MONDAY,
    connections: [],
    bio: "",
    others: [],
    format: 1,
  },
  location: "https://github.com/facetcounter-test/facetcounter-test-nntp2.git",
  ...change,
});

/** A status before the profile is made, when there is none to show. */
export const unready = (stage: "no-repo" | "no-key" | "no-profile"): Status => {
  const { meDir, keyFile } = status();
  return { stage, meDir, keyFile };
};

export const connection = (
  publicKey: string,
  alias?: string,
  change: Partial<Omit<ConnectionView, "connection">> = {},
): ConnectionView => ({
  dir: alias ?? publicKey.slice(0, 16),
  connection: {
    publicKey,
    type: "pull",
    location: `https://github.com/${alias ?? "someone"}/nntp2.git`,
    ...(alias === undefined ? {} : { alias }),
    others: [],
  },
  cloned: true,
  fetchedAt: MONDAY,
  warnings: [],
  ...change,
});

export const connections = (list: readonly ConnectionView[] = [], strays: readonly string[] = []): Connections => ({
  connections: list,
  strays,
});

/** The first version of something `author` wrote. `id` is its contentid. */
export const item = (author: string, id: string, change: Partial<ItemView> = {}): ItemView => ({
  key: `${author}/${id}/1`,
  author,
  mine: author === ME,
  created: MONDAY,
  edited: false,
  type: "text/markdown",
  text: `The text of ${id}`,
  files: [],
  ...change,
});

export const thread = (
  shown: ItemView,
  replies: readonly ThreadView[] = [],
  reactions: readonly ReactionView[] = [],
): ThreadView => ({ item: shown, replies, reactions });

export const feed = (...threads: ThreadView[]): Feed => ({ threads });

/** What signing an item returns: its key, and the feed it is now in. */
export const signed = (...threads: ThreadView[]): Signed => ({ key: `${ME}/new/1`, feed: feed(...threads) });

/** What is not published: nothing, unless `change` says. */
export const unpublished = (change: Partial<PublishState> = {}): PublishState => ({
  changes: [],
  unpushed: 0,
  problems: [],
  warnings: [],
  older: 0,
  upgrades: [],
  ...change,
});

/** What the server has on disk, and returns to each `GET`. */
export interface Disk {
  readonly status: Status;
  readonly connections: Connections;
  readonly feed: Feed;
  readonly publish: PublishState;
}

/** Makes the server answer each `GET` with what is in `disk`: by default someone set up, with nothing else. */
export function serve(disk: Partial<Disk> = {}): void {
  vi.mocked(api.status).mockResolvedValue(disk.status ?? status());
  vi.mocked(api.connections).mockResolvedValue(disk.connections ?? connections());
  vi.mocked(api.feed).mockResolvedValue(disk.feed ?? feed());
  vi.mocked(api.publishState).mockResolvedValue(disk.publish ?? unpublished());
}

/** A page with an empty cache, in the same strict mode as the app. */
function page() {
  // Every client reports to the one mutation cache that `Operations` reads.
  mutationCache.clear();
  const client = createClient();
  return function Page({ children }: { children: React.ReactNode }) {
    return (
      <StrictMode>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </StrictMode>
    );
  };
}

/** Draws `ui` in a page of its own, with a user to press and type in it. */
export function show(ui: React.ReactNode) {
  const user = userEvent.setup();
  return { user, ...render(ui, { wrapper: page() }) };
}

/** Runs a hook in a page of its own. */
export function run<Result>(useIt: () => Result) {
  return renderHook(useIt, { wrapper: page() });
}
