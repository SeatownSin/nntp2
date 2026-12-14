/** The parts of an item's key, `<public key>/<contentid>/<version>`. */
import type { ItemView } from "../types.ts";

/** An item's key without its version, which means every version of it. */
export function everyVersion(item: ItemView): string {
  return item.key.slice(0, item.key.lastIndexOf("/"));
}

/** The version in an item's key, `<public key>/<contentid>/<version>`. */
export function versionOf(item: ItemView): number {
  return Number(item.key.slice(item.key.lastIndexOf("/") + 1));
}
