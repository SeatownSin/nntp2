import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

/**
 * What this browser keeps under `key`, or null, and a function that changes
 * it. Every component that uses the same key sees a change at once.
 */
export function useStored(key: string): readonly [string | null, (value: string | null) => void] {
  const value = useSyncExternalStore(
    (changed) => {
      listeners.add(changed);
      // Another tab changed it.
      window.addEventListener("storage", changed);
      return () => {
        listeners.delete(changed);
        window.removeEventListener("storage", changed);
      };
    },
    () => localStorage.getItem(key),
  );
  const set = (next: string | null) => {
    if (next === null) localStorage.removeItem(key);
    else localStorage.setItem(key, next);
    for (const changed of listeners) changed();
  };
  return [value, set];
}
