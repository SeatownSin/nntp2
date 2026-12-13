import { useSyncExternalStore } from "react";
import { useStatus } from "./queries.ts";

const listeners = new Set<() => void>();

/**
 * Whether "Publish" asks first, and a function that changes it. The choice is
 * kept in this browser, for one identity on one branch: someone who turns it
 * off while trying things out on a branch is still asked on their real one.
 */
export function useAskBeforePublishing(): readonly [boolean, (ask: boolean) => void] {
  const { data: status } = useStatus();
  const key = `publish-without-asking ${status?.publicKey ?? ""} ${status?.branch ?? ""}`;
  const ask = useSyncExternalStore(
    (changed) => {
      listeners.add(changed);
      // Another tab changed it.
      window.addEventListener("storage", changed);
      return () => {
        listeners.delete(changed);
        window.removeEventListener("storage", changed);
      };
    },
    () => localStorage.getItem(key) === null,
  );
  const set = (next: boolean) => {
    if (next) localStorage.removeItem(key);
    else localStorage.setItem(key, "yes");
    for (const changed of listeners) changed();
  };
  return [ask, set];
}
