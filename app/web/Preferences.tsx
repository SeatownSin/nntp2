/** The preferences page: how the app behaves in this browser. Nothing here is content, and nothing is published. */
import { Look } from "./Look.tsx";
import { useAskBeforePublishing } from "./useAskBeforePublishing.ts";
import { PAGES } from "./usePage.ts";

/** `ready` is whether the user is set up. Before that, what belongs to an identity is left out. */
export function Preferences({ ready }: { ready: boolean }) {
  return (
    <>
      <p className="small">
        {ready ? <a href={PAGES.feed}>Back to the feed</a> : <a href={PAGES.profile}>Back to setting up</a>}
      </p>
      <section className="card">
        <h2>Preferences</h2>
        <p className="muted small">
          These are for this browser only. A change takes effect at once, and none of it is published.
        </p>
        <Look />
        {ready && <Publishing />}
      </section>
    </>
  );
}

function Publishing() {
  const [ask, setAsk] = useAskBeforePublishing();
  return (
    <>
      <h3>Publishing</h3>
      <label className="check small">
        <input type="checkbox" checked={ask} onChange={(e) => setAsk(e.target.checked)} />
        Ask before publishing, and show what will be published.
      </label>
    </>
  );
}
