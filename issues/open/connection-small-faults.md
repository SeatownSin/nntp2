# Small faults in connections and troubleshooting

Level: low
Confirmed: no

## Where

`src/connections.ts`, `src/troubleshoot.ts`, `src/git.ts`.

## What happens

1. With an `insteadOf` rule in git's settings, a connection always has a
   warning that its copy fetches from another address (`view`).
2. For a profile in a newer format, `connection troubleshoot` says that only
   its owner can fix it, when the user has to update nntp2.
3. For a host that is not GitHub, `connection troubleshoot` gives steps for
   GitHub.
4. `connection troubleshoot` makes the connections directory, although it says
   that it changes nothing (`checkCopy`).
5. With ten directories with key-like names before the real one, `connection
   find` says that there is no profile yet, and `connection create` accepts
   the same address.
6. No test fails without the `--` before an address in `clone` and `peek`, the
   limits `PEEK_FILES` and `MOST_FOUND`, or the check for spaces in a
   location.
