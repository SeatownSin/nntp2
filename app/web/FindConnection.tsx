import { useId, useState } from "react";
import { readWho } from "../../src/githubaddress.ts";
import type { Found } from "../types.ts";
import { ErrorText } from "./common.tsx";
import { useFind } from "./queries.ts";
import { Troubleshoot } from "./Troubleshoot.tsx";

/**
 * Finds someone by their username or an address, and fills in the rest.
 * `location` is the one filled in now, which is the one chosen.
 */
export function FindConnection(props: {
  location: string;
  onLocation: (location: string) => void;
  onFound: (found: Found) => void;
  /** Called with a connection line, which needs no finding. */
  onLine: (line: string) => void;
}) {
  const { location, onLocation, onFound, onLine } = props;
  const [text, setText] = useState("");
  const find = useFind();
  const group = useId();
  const choose = (found: Found) => {
    onLocation(found.location);
    onFound(found);
  };
  const start = (who: string) => {
    if (/(^|\s)location=/.test(who)) {
      onLine(who);
      setText("");
      return;
    }
    const read = readWho(who);
    // What the address says is there at once, and the profile follows.
    if (read !== undefined && "location" in read) onLocation(read.location);
    find.mutate(who.trim(), {
      onSuccess({ account, found }) {
        if (account === undefined) found.forEach(onFound);
        else if (found.length === 1) choose(found[0]!);
      },
    });
  };
  const result = find.data;
  return (
    <form
      className="find"
      onSubmit={(e) => {
        e.preventDefault();
        start(text);
      }}
    >
      <label>
        GitHub address or username
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="https://github.com/<them>/<handle>-nntp2, or <them>"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          required
        />
      </label>
      <button type="submit" className="secondary" disabled={find.isPending}>
        {find.isPending ? "Looking…" : "Find"}
      </button>
      <ErrorText error={find.error} />
      <div role="status" className="small">
        {result?.found.length === 0 && (
          <p className="warning">
            {result.account} has no repository on GitHub whose name ends in -nntp2. Theirs may have another name: ask
            them for its address.
          </p>
        )}
        {result !== undefined && result.found.length > 1 && <p>Choose who to add:</p>}
      </div>
      {result !== undefined && result.found.length > 0 && (
        <ul className="found small">
          {result.found.map((f) => (
            <li key={f.location} data-testid="found">
              {result.found.length > 1 ? (
                <label className="check">
                  <input type="radio" name={group} checked={f.location === location} onChange={() => choose(f)} />
                  <FoundName found={f} />
                </label>
              ) : (
                <FoundName found={f} />
              )}
              {f.problem !== undefined && <p className="warning">{f.problem}</p>}
              {f.publicKey === undefined && <Troubleshoot who={f.location} />}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

function FoundName({ found }: { found: Found }) {
  return (
    <span>
      {found.publicKey !== undefined && <strong>{found.handle ?? "(no handle)"} </strong>}
      <code className="muted">{found.location}</code>
    </span>
  );
}
