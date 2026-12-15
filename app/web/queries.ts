/**
 * Reads and changes what the server has. Every component gets its data from
 * the hooks here, so two that show the same thing share one copy. The server
 * reads the disk for each request, and this is the only cache.
 */
import {
  type QueryKey,
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { Connections, Feed } from "../types.ts";
import { api } from "./api.ts";
import { fetchResult, withFetchWarnings } from "./fetches.ts";
import { toBase64 } from "./chosenImage.ts";
import type { Words } from "./operations.ts";
import { useGitMode } from "./useGitMode.ts";

const STATUS = ["status"];
const CONNECTIONS = ["connections"];
/** The key of a fetch, which is one kind of change to the connections. */
const FETCH = [...CONNECTIONS, "fetch"];
const FEED = ["feed"];
const PUBLISH = ["publish"];

export const useStatus = () => useQuery({ queryKey: STATUS, queryFn: api.status });
export const useFeed = () => useQuery({ queryKey: FEED, queryFn: api.feed });
export const usePublishState = () => useQuery({ queryKey: PUBLISH, queryFn: api.publishState });

/** Your connections, with what the last fetch warned about. */
export function useConnections() {
  const query = useQuery({ queryKey: CONNECTIONS, queryFn: api.connections });
  const fetched = useMutationState({
    filters: { mutationKey: FETCH, status: "success" },
    select: (mutation) => mutation.state.data as Connections,
  }).at(-1);
  return { error: query.error, data: query.data && withFetchWarnings(query.data, fetched) };
}

/**
 * A change whose route returns the new state of `key`. The state goes into
 * the cache, and everything else is read again, since one change on disk can
 * show in several places. `words` is what `Operations` says about it.
 */
function useChange<Result, Input = void>(
  key: QueryKey,
  call: (input: Input) => Promise<Result>,
  words: Words<Result>,
  mutationKey = key,
) {
  const client = useQueryClient();
  return useMutation({
    mutationKey,
    meta: { ...words },
    mutationFn: (input: Input) => call(input),
    onSuccess: async (result) => {
      // A read that started before the change would put the old state back.
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, result);
      void client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== key[0] });
    },
  });
}

export const useCreateRepository = () =>
  useChange(STATUS, api.createRepository, {
    doing: "Setting up your content repository on GitHub…",
    failed: "Could not set up your content repository.",
    done: "Your content repository is ready.",
  });
export const useInit = () =>
  useChange(STATUS, api.init, {
    doing: "Cloning your content repository…",
    failed: "Could not clone your content repository.",
    done: "Cloned your content repository.",
  });
export const useKeygen = () =>
  useChange(STATUS, api.keygen, {
    doing: "Creating your key…",
    failed: "Could not create a key.",
    done: "Created your key.",
  });
export const useSetProfile = () =>
  useChange(STATUS, api.profile, {
    doing: "Saving your profile…",
    failed: "Could not save your profile.",
    done: "Saved your profile.",
  });

/**
 * A question that uses the network, so it is asked only when the user wants
 * to know. It changes nothing, and nothing is read again after it.
 */
function useQuestion<Result, Input>(call: (input: Input) => Promise<Result>, words: Words<Result>) {
  return useMutation({ meta: { ...words }, mutationFn: (input: Input) => call(input) });
}

export function useFind() {
  const [git] = useGitMode();
  return useQuestion((who: string) => api.find({ who, git }), {
    doing: "Looking for them…",
    failed: "Could not look for them.",
    done: "Looked for them.",
  });
}
export const useTroubleshoot = () =>
  useQuestion(api.troubleshoot, {
    doing: "Testing what fetching needs…",
    failed: "Could not test what fetching needs.",
    done: "Tested what fetching needs.",
  });

export function useConnect() {
  const [git] = useGitMode();
  return useChange(
    CONNECTIONS,
    (request: { location: string; alias?: string; key?: string }) => api.connect({ ...request, git }),
    {
      doing: "Adding the connection…",
      failed: "Could not add the connection.",
      done: "Added the connection.",
    },
  );
}
export const useDisconnect = () =>
  useChange(CONNECTIONS, api.disconnect, {
    doing: "Disconnecting…",
    failed: "Could not disconnect.",
    done: "Disconnected.",
  });
export function useFetchAll() {
  const [git] = useGitMode();
  return useChange(
    CONNECTIONS,
    () => api.refresh({ git }),
    {
      doing: "Fetching from your connections…",
      failed: "Could not fetch.",
      done: fetchResult,
      partly: (fetched) => fetched.connections.some((c) => c.unreachable),
    },
    FETCH,
  );
}
/** Whether a change to the connections is running. */
export const useConnectionsBusy = () => useIsMutating({ mutationKey: CONNECTIONS }) > 0;

interface NewPost {
  readonly title?: string;
  readonly text: string;
  readonly images: readonly { readonly file: Blob; readonly alt: string }[];
  /** The public keys that a private post is for. Absent: it is public. */
  readonly to?: readonly string[];
}

/** Makes `call`, which signs an item, give only the new feed: the page has no use for the item's key. */
const feedFrom =
  <Input>(call: (input: Input) => Promise<{ readonly feed: Feed }>) =>
  async (input: Input) =>
    (await call(input)).feed;

export const usePost = () =>
  useChange(
    FEED,
    feedFrom(async ({ images, to, ...post }: NewPost) =>
      api.post({
        ...post,
        ...(to === undefined ? {} : { private: true, to }),
        images: await Promise.all(images.map(async (i) => ({ data: await toBase64(i.file), alt: i.alt }))),
      }),
    ),
    { doing: "Saving your post…", failed: "Could not save your post.", done: "Saved your post." },
  );
export const useReply = () =>
  useChange(FEED, feedFrom(api.reply), {
    doing: "Saving your reply…",
    failed: "Could not save your reply.",
    done: "Saved your reply.",
  });
export const useReact = () =>
  useChange(FEED, feedFrom(api.react), {
    doing: "Saving your reaction…",
    failed: "Could not save your reaction.",
    done: "Saved your reaction.",
  });
export const useUnreact = () =>
  useChange(FEED, api.unreact, {
    doing: "Taking back your reaction…",
    failed: "Could not take back your reaction.",
    done: "Took back your reaction.",
  });
export const useEdit = () =>
  useChange(FEED, feedFrom(api.edit), {
    doing: "Saving your edit…",
    failed: "Could not save your edit.",
    done: "Saved your edit.",
  });
export const useRemove = () =>
  useChange(FEED, api.remove, {
    doing: "Removing it…",
    failed: "Could not remove it.",
    done: "Removed it from your repository.",
  });
/** Whether a change to your own content is running. */
export const useFeedBusy = () => useIsMutating({ mutationKey: FEED }) > 0;

export const useUpgrade = () =>
  useChange(PUBLISH, api.upgrade, {
    doing: "Upgrading your content…",
    failed: "Could not upgrade your content.",
    done: "Upgraded your content. It is not published yet.",
  });
export const usePublish = () =>
  useChange(PUBLISH, api.publish, {
    doing: "Publishing…",
    failed: "Could not publish.",
    done: "Published.",
  });
