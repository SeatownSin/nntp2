# A save that is cut short destroys the profile

Level: high
Plan: one-change-at-a-time
Confirmed: no

## Where

`writeOwnProfile` in `src/own/profile.ts`; `writeOwnItem` in
`src/own/items.ts`.

## What happens

The write empties the old file first. If it stops halfway, as with a full
disk, the profile fails verification and every verb that needs it fails.
Connections and a bio that were not published are gone. An item that is cut
short stays too, and stops every publish.

## How to see it

1. Have a profile of more than 2 KB.
2. Run `sh -c 'ulimit -f 2; exec node src/cli.ts identity set --handle
   brianKantor'`.
3. `identity show` says that the signature does not match.

## What should happen

The old profile is untouched, and a cut-off item is removed.
