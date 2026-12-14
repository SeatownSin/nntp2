import { useState } from "react";
import type { PublishState } from "../types.ts";
import { Dialog, ErrorText, when } from "./common.tsx";
import { lastFetched } from "./fetches.ts";
import { useConnections, useConnectionsBusy, useFetchAll, usePublish, usePublishState } from "./queries.ts";
import { useAskBeforePublishing } from "./useAskBeforePublishing.ts";

/** Publishing alone, or fetching and publishing. */
type Kind = "publish" | "both";

/**
 * Fetching and publishing, together or each alone, with when you last
 * fetched and what is not published. It stays in view above the feed.
 */
export function SyncBar() {
  const { data: state, error } = usePublishState();
  const { data: list } = useConnections();
  const fetchAll = useFetchAll();
  const publish = usePublish();
  const fetching = useConnectionsBusy();
  const [ask, setAsk] = useAskBeforePublishing();
  const [asking, setAsking] = useState<Kind>();
  const pending = state !== undefined && state.changes.length + state.unpushed > 0;
  const stopped = state !== undefined && state.problems.length > 0;
  const last = list && lastFetched(list);

  // `Operations` shows how each is going and how it came out. Both start at
  // once: neither needs the other, and something the user writes during a long
  // fetch would otherwise be published without being in the list they saw.
  const go = (kind: Kind) => {
    publish.mutate();
    if (kind === "both") fetchAll.mutate();
  };
  const start = (kind: Kind) => (ask ? setAsking(kind) : go(kind));
  return (
    <div className="sync-bar">
      <div className="row">
        {/* With nothing to publish there is nothing to ask, and fetching is all there is to do. */}
        <button
          onClick={() => (pending ? start("both") : fetchAll.mutate())}
          disabled={fetching || publish.isPending || stopped || state === undefined}
        >
          Fetch and publish
        </button>
        <button className="secondary" onClick={() => fetchAll.mutate()} disabled={fetching}>
          {fetchAll.isPending ? "Fetching…" : "Fetch"}
        </button>
        <button
          className="secondary"
          onClick={() => start("publish")}
          disabled={publish.isPending || !pending || stopped}
        >
          {publish.isPending ? "Publishing…" : "Publish"}
        </button>
        <div className="sync-state">
          <span className="muted">{last === undefined ? "Nothing fetched yet" : `Last fetched ${when(last)}`}</span>
          {state !== undefined && (
            <span role="status">
              <button
                className={stopped ? "summary stopped" : pending ? "summary" : "summary muted"}
                data-testid="publish-summary"
                popoverTarget="unpublished"
              >
                {stopped ? "Something stops a publish" : summary(state)} <span aria-hidden="true">▾</span>
              </button>
            </span>
          )}
        </div>
      </div>
      <ErrorText error={error} />
      {state !== undefined && (
        <div id="unpublished" popover="auto" data-testid="unpublished">
          {!pending && !stopped && <p className="small muted">There is nothing to publish.</p>}
          <Unpublished state={state} />
        </div>
      )}
      {asking && state !== undefined && (
        <Confirm
          state={state}
          kind={asking}
          onYes={(askAgain) => {
            setAsk(askAgain);
            setAsking(undefined);
            go(asking);
          }}
          onClose={() => setAsking(undefined)}
        />
      )}
    </div>
  );
}

/**
 * Asks before publishing, with what will be published and the warning in
 * view. It closes on yes, so the user can go on while it runs.
 */
function Confirm(props: {
  state: PublishState;
  kind: Kind;
  /** Called with whether to ask again the next time. */
  onYes: (askAgain: boolean) => void;
  onClose: () => void;
}) {
  const { state, kind, onYes, onClose } = props;
  const [askAgain, setAskAgain] = useState(true);
  const both = kind === "both";
  return (
    <Dialog title={both ? "Fetch and publish" : "Publish"} onClose={onClose}>
      <Unpublished state={state} />
      <p className="warning">
        Publishing is permanent. Anyone can copy what you publish, and you cannot take those copies back. Removing
        something later only changes what your own repository serves from then on.
      </p>
      <div className="answer">
        {/* "Cancel" is first, so it has the focus and a second Enter publishes nothing. */}
        <div className="row">
          <button className="secondary" onClick={onClose}>
            Cancel
          </button>
          <button onClick={() => onYes(askAgain)}>{both ? "Fetch and publish now" : "Publish now"}</button>
        </div>
        <label className="check small">
          <input type="checkbox" checked={!askAgain} onChange={(e) => setAskAgain(!e.target.checked)} />
          Don't show this again
        </label>
      </div>
      {!askAgain && (
        <p className="muted small">
          From then on "Publish" publishes at once. You can turn this back on under "Preferences".
        </p>
      )}
    </Dialog>
  );
}

/** Each file that is not published, and what stops a publish or is worth knowing first. */
function Unpublished({ state }: { state: PublishState }) {
  return (
    <>
      {state.problems.length > 0 && (
        <>
          <p className="warning small">These stop a publish:</p>
          <ul className="small">
            {state.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </>
      )}
      {state.warnings.map((w) => (
        <p key={w} className="warning small">
          {w}
        </p>
      ))}
      {state.changes.length > 0 && (
        <ul className="changes small">
          {state.changes.map((c) => (
            <li key={c.path}>
              <span className="type">{c.kind}</span> {c.what}
              <br />
              <code className="muted">{c.path}</code>
            </li>
          ))}
        </ul>
      )}
      {state.unpushed > 0 && (
        <p className="small">
          {state.unpushed} commit{state.unpushed === 1 ? "" : "s"} not pushed yet.
        </p>
      )}
    </>
  );
}

/** What is not published, in a few words. */
export function summary(state: PublishState): string {
  const n = state.changes.length;
  if (n > 0) return `${n} change${n === 1 ? "" : "s"} not published`;
  if (state.unpushed > 0) return `${state.unpushed} commit${state.unpushed === 1 ? "" : "s"} not pushed`;
  return "Everything is published";
}
