import { useState } from "react";
import type { ConnectionView } from "../types.ts";
import { useConnections } from "./queries.ts";

export interface ConnectionFilter {
  /** The connections chosen. With none, the feed shows everything. */
  readonly chosen: readonly ConnectionView[];
  /** Chooses a connection by its public key, or takes the choice back. */
  readonly toggle: (publicKey: string) => void;
  readonly clear: () => void;
}

/** The connections the user has chosen to see. One that is removed is no longer chosen. */
export function useConnectionFilter(): ConnectionFilter {
  const all = useConnections().data?.connections ?? [];
  const [keys, setKeys] = useState<readonly string[]>([]);
  return {
    chosen: all.filter((c) => keys.includes(c.connection.publicKey)),
    toggle: (key) => setKeys((now) => (now.includes(key) ? now.filter((k) => k !== key) : [...now, key])),
    clear: () => setKeys([]),
  };
}
