import { useId, useState } from "react";
import { PRIVATE_WARNING, type Section, sectionOf, type SectionState } from "../../src/privacy.ts";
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
  const ask = useAsk();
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
  const mustAsk = state !== undefined && SECTIONS.some((s) => ask[s].on && !sectionOf(state, s).empty);
  const start = (kind: Kind) => (mustAsk ? setAsking(kind) : go(kind));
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
          <Stopping state={state} />
          {SECTIONS.map((s) => (
            <Unpublished key={s} section={s} state={sectionOf(state, s)} />
          ))}
        </div>
      )}
      {asking && state !== undefined && (
        <Confirm
          state={state}
          kind={asking}
          asked={SECTIONS.filter((s) => ask[s].on)}
          onYes={(stop) => {
            for (const s of stop) ask[s].set(false);
            setAsking(undefined);
            go(asking);
          }}
          onClose={() => setAsking(undefined)}
        />
      )}
    </div>
  );
}

/** Whether each section is asked about, and how to change that. */
function useAsk(): Readonly<Record<Section, { readonly on: boolean; readonly set: (ask: boolean) => void }>> {
  const [askPublic, setPublic] = useAskBeforePublishing("public");
  const [askPrivate, setPrivate] = useAskBeforePublishing("private");
  return { public: { on: askPublic, set: setPublic }, private: { on: askPrivate, set: setPrivate } };
}

const SECTIONS: readonly Section[] = ["public", "private"];
const TITLES: Readonly<Record<Section, string>> = { public: "Public", private: "Private" };
const WARNINGS: Readonly<Record<Section, string>> = {
  public:
    "Publishing is permanent. Anyone can copy what you publish, and you cannot take those copies back. Removing " +
    "something later only changes what your own repository serves from then on.",
  private: PRIVATE_WARNING,
};

/**
 * Asks before publishing, with what will be published and the warnings in
 * view. Public and private are asked about apart, and published together: a
 * publish is one commit. A section the user is not asked about has one line,
 * so that nothing goes out unmentioned. It closes on yes, so the user can go
 * on while it runs.
 */
function Confirm(props: {
  state: PublishState;
  kind: Kind;
  /** The sections whose question is on. */
  asked: readonly Section[];
  /** Called with the sections not to ask about again. */
  onYes: (stop: readonly Section[]) => void;
  onClose: () => void;
}) {
  const { state, kind, asked, onYes, onClose } = props;
  const [stop, setStop] = useState<readonly Section[]>([]);
  const both = kind === "both";
  return (
    <Dialog title={both ? "Fetch and publish" : "Publish"} onClose={onClose}>
      <Stopping state={state} />
      {SECTIONS.map((s) => {
        const section = sectionOf(state, s);
        if (section.empty) return null;
        if (!asked.includes(s)) {
          return (
            <p key={s} className="small">
              {alsoPublishes(s, section)}
            </p>
          );
        }
        return (
          <Unpublished key={s} section={s} state={section}>
            <p className="warning">{WARNINGS[s]}</p>
            <label className="check small">
              <input
                type="checkbox"
                checked={stop.includes(s)}
                onChange={(e) => setStop(e.target.checked ? [...stop, s] : stop.filter((other) => other !== s))}
              />
              Don't show this again
            </label>
          </Unpublished>
        );
      })}
      {stop.length > 0 && (
        <p className="muted small">
          From then on "Publish" does not ask about it. You can turn this back on under "Preferences".
        </p>
      )}
      <div className="row end">
        {/* It has the focus, so a second Enter publishes nothing. `showModal` looks for the attribute, which React's `autoFocus` does not set. */}
        <button className="secondary" onClick={onClose} ref={(button) => button?.setAttribute("autofocus", "")}>
          Cancel
        </button>
        <button onClick={() => onYes(stop)}>{both ? "Fetch and publish now" : "Publish now"}</button>
      </div>
    </Dialog>
  );
}

/** One line for a section that the user is not asked about. */
function alsoPublishes(section: Section, { changes, unpushed }: SectionState): string {
  // A commit that was not pushed is all there is when nothing changed since.
  const n = changes.length > 0 ? changes.length : unpushed;
  return `Also publishes ${n} ${section} change${n === 1 ? "" : "s"}.`;
}

/** What stops a publish, or is worth knowing first, whichever section it is about. */
function Stopping({ state }: { state: PublishState }) {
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
    </>
  );
}

/** Each file in one section that is not published, then `children`. Nothing when the section is empty. */
function Unpublished(props: { section: Section; state: SectionState; children?: React.ReactNode }) {
  const { changes, unpushed, empty } = props.state;
  const heading = useId();
  if (empty) return null;
  return (
    <section aria-labelledby={heading} className="publish-section">
      <h2 id={heading}>{TITLES[props.section]}</h2>
      {changes.length > 0 && (
        <ul className="changes small">
          {changes.map((c) => (
            <li key={c.path}>
              <span className="type">{c.kind}</span> {c.what}
              <br />
              <code className="muted">{c.path}</code>
            </li>
          ))}
        </ul>
      )}
      {unpushed > 0 && (
        <p className="small">
          {unpushed} commit{unpushed === 1 ? "" : "s"} not pushed yet.
        </p>
      )}
      {props.children}
    </section>
  );
}

/** What is not published, in a few words. */
export function summary(state: PublishState): string {
  const n = state.changes.length;
  if (n > 0) return `${n} change${n === 1 ? "" : "s"} not published`;
  if (state.unpushed > 0) return `${state.unpushed} commit${state.unpushed === 1 ? "" : "s"} not pushed`;
  return "Everything is published";
}
