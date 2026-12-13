import { useOperations } from "./operations.ts";

/** What is running now, and how the last few things the user did came out. */
export function Operations() {
  const operations = useOperations();
  return (
    <section className="operations small" aria-label="Activity" data-testid="operations">
      <div role="status">
        {operations.length === 0 ? (
          <p className="muted">Nothing is running.</p>
        ) : (
          <ul>
            {operations.map((o) => (
              <li key={o.id} className={o.state}>
                <time className="muted" dateTime={new Date(o.at).toISOString()}>
                  {new Date(o.at).toLocaleTimeString()}
                </time>
                <span>{o.text}</span>
                {o.detail !== undefined && <span className="detail">{o.detail}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
