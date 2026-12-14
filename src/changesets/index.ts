/**
 * Every changeset, in order. Each takes a file from one format version to the
 * next, and is in a file named for the version it leads to: `2.ts` goes from
 * 1 to 2. One that is on `main` is never changed and never deleted. See
 * "Changing the format" in the structure skill.
 */
import type { Changeset } from "../signed.ts";

export const CHANGESETS: readonly Changeset[] = [];
