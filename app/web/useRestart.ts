import { useEffect, useState } from "react";
import { useServer } from "./queries.ts";
import { reload } from "./reload.ts";

/** How long a server may take to come back, in milliseconds. */
export const PATIENCE = 60_000;

/**
 * Waits for the next server, and then loads the page again. `from` is when
 * the one that is going away started, or undefined when none is. Returns what
 * is going on: after a minute it gives up. While no server is there every
 * question fails, and that is no error.
 */
export function useRestart(from: string | undefined): "no" | "waiting" | "late" {
  const [late, setLate] = useState(false);
  const { data: server } = useServer(from !== undefined && !late);
  const isBack = from !== undefined && server !== undefined && server.startedAt !== from;
  useEffect(() => {
    if (from === undefined) return;
    const timer = setTimeout(() => setLate(true), PATIENCE);
    return () => clearTimeout(timer);
  }, [from]);
  useEffect(() => {
    if (isBack) reload();
  }, [isBack]);
  return from === undefined ? "no" : late && !isBack ? "late" : "waiting";
}
