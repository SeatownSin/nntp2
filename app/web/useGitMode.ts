import type { GitMode } from "../types.ts";
import { useStored } from "./useStored.ts";

/**
 * How git is to reach GitHub first, and a function that changes it. It is a
 * fact about this computer, so it is the same for every identity.
 */
export function useGitMode(): readonly [GitMode, (mode: GitMode) => void] {
  const [kept, keep] = useStored("git-mode");
  return [kept === "cli" ? "cli" : "https", keep];
}
