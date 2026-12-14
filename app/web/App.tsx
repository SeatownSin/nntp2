import { useEffect } from "react";
import type { Status } from "../types.ts";
import { ErrorText, PublicKey } from "./common.tsx";
import { ConnectionsBar } from "./Connections.tsx";
import { Compose, Feed } from "./Feed.tsx";
import { GitModeSwitch } from "./GitMode.tsx";
import { Operations } from "./Operations.tsx";
import { Profile, Setup } from "./Profile.tsx";
import { SyncBar } from "./Publish.tsx";
import { useStatus } from "./queries.ts";
import { useConnectionFilter } from "./useConnectionFilter.ts";
import { PAGES, usePage } from "./usePage.ts";

export function App() {
  const { data: status, error } = useStatus();
  const ready = status?.stage === "ready";
  const page = usePage();
  // Nothing but the setup steps works before they are done, so they are the page to be on.
  useEffect(() => {
    if (status !== undefined && !ready && page !== "profile") location.replace(PAGES.profile);
  }, [status, ready, page]);

  return (
    <>
      <header>
        <h1>
          <a className="wordmark" href={PAGES.feed}>
            nntp2
          </a>
        </h1>
        {ready && (
          <a className="me" href={PAGES.profile} aria-current={page === "profile" ? "page" : undefined}>
            <strong>{status.profile!.handle ?? "(no handle)"}</strong> <PublicKey id={status.profile!.publicKey} />
          </a>
        )}
        {ready && <GitModeSwitch />}
      </header>
      {ready ? (
        <Ready status={status} error={error} />
      ) : (
        <main className="setup">
          <ErrorText error={error} />
          {status !== undefined ? (
            <Setup status={status} />
          ) : (
            error === null && <p className="muted">Working out who you are…</p>
          )}
          <Branch name={status?.branch} />
        </main>
      )}
    </>
  );
}

/** The branch you are on, when it is not the default one. */
function Branch({ name }: { name: string | undefined }) {
  if (!name) return null;
  return (
    <p className="small">
      <span className="branch" title="Publishes to this branch, and reads it from everyone who has it">
        branch {name}
      </span>
    </p>
  );
}

/** Your connections at the side, and beside them the feed or your profile. */
function Ready({ status, error }: { status: Status; error: Error | null }) {
  const page = usePage();
  const filter = useConnectionFilter();
  const toggle = (publicKey: string) => {
    filter.toggle(publicKey);
    // Choosing someone is asking to see the feed.
    location.hash = PAGES.feed;
  };
  return (
    <div className="layout">
      <div className="side">
        <ConnectionsBar filter={{ ...filter, toggle }} />
        <div className="foot">
          <Branch name={status.branch} />
          <Operations />
        </div>
      </div>
      <div className="column">
        <SyncBar />
        {/* Hidden and not taken out, so that a post being written is still there after a look at the profile. */}
        <main hidden={page !== "feed"}>
          <ErrorText error={error} />
          {/* A new post shows at once, also when the connections chosen have no part in it. */}
          <Compose onPosted={filter.clear} />
          <Feed filter={filter} />
        </main>
        {page === "profile" && (
          <main>
            <ErrorText error={error} />
            <Profile status={status} />
          </main>
        )}
      </div>
    </div>
  );
}
