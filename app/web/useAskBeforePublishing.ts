import { useStatus } from "./queries.ts";
import { useStored } from "./useStored.ts";

/**
 * Whether "Publish" asks first, and a function that changes it. The choice is
 * kept in this browser, for one identity on one branch: someone who turns it
 * off while trying things out on a branch is still asked on their real one.
 */
export function useAskBeforePublishing(): readonly [boolean, (ask: boolean) => void] {
  const { data: status } = useStatus();
  const [kept, keep] = useStored(`publish-without-asking ${status?.publicKey ?? ""} ${status?.branch ?? ""}`);
  return [kept === null, (ask) => keep(ask ? null : "yes")];
}
