import { useState } from "react";
import type { Check } from "../types.ts";
import { Dialog, ErrorText } from "./common.tsx";
import { useTroubleshoot } from "./queries.ts";

/**
 * A link that tests what fetching needs, and shows what it found. `who` is a
 * connection's public key or an address.
 */
export function Troubleshoot({ who }: { who: string }) {
  const [open, setOpen] = useState(false);
  const test = useTroubleshoot();
  const start = () => test.mutate(who);
  return (
    <>
      <button
        type="button"
        className="link small"
        onClick={() => {
          setOpen(true);
          start();
        }}
      >
        Troubleshoot
      </button>
      {open && (
        <Dialog title="Troubleshooting" onClose={() => setOpen(false)}>
          <div role="status">
            {test.isPending && <p className="muted">Testing what fetching needs. This can take a minute…</p>}
            {test.data !== undefined && (
              <>
                <p className="small">
                  Reading <code>{test.data.location}</code>
                </p>
                <p>{verdict(test.data.checks)}</p>
              </>
            )}
          </div>
          <ErrorText error={test.error} />
          <ul className="checks small">
            {test.data?.checks.map((c) => (
              <li key={c.name} className={c.result} data-testid="check">
                <strong>{c.name}:</strong> {RESULTS[c.result]}
                <p className="muted">{c.detail}</p>
                {c.fix !== undefined && <p>{c.fix}</p>}
              </li>
            ))}
          </ul>
          <div className="row end">
            <button type="button" className="secondary" onClick={() => setOpen(false)}>
              Close
            </button>
            <button type="button" disabled={test.isPending} onClick={start}>
              Test again
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

const RESULTS: Readonly<Record<Check["result"], string>> = {
  ok: "yes",
  note: "no, but fetching works without it",
  problem: "no",
};

function verdict(checks: readonly Check[]): string {
  return checks.some((c) => c.result === "problem")
    ? "Something stops a fetch. What to do is under the tests that failed."
    : 'Nothing stops a fetch now. Close this and press "Fetch".';
}
