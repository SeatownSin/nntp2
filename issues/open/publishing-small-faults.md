# Small faults in publishing and versions

Level: low
Confirmed: no

## Where

`src/own/`, `src/profile.ts`.

## What happens

1. When another computer published first, the message says to publish again,
   which fails every time (`src/own/publish.ts`).
2. After version 2 is removed, the next edit is version 2 again
   (`src/own/items.ts`). If the first was published, replies to it now point
   at other text, and `docs/format.md` says that a version always has the same
   bytes.
3. No test fails when an item may pass as a profile (`src/profile.ts`), or
   without `wx` on the key file (`src/own/keyfile.ts`). Another check covers
   each of them today.
