# A removed key file is still pushed

Level: high
Plan: key-in-commits
Confirmed: no

## Where

`checkKeyIgnored` in `src/own/keyfile.ts`, `publish` in `src/own/publish.ts`.

## What happens

When the key file is in a commit that is not published yet, a publish refuses
and says to run `git rm --cached`. After that the next publish succeeds and
pushes the older commit, with the key in it. Committing the removal does not
help.

## How to see it

1. Commit `identity.key` in `me/` by hand, with `git add -f`.
2. Publish. It refuses.
3. Run `git rm --cached identity.key`, and publish again.
4. `git show main:identity.key` in the remote gives the secret.

## What should happen

A publish refuses while any commit it would push holds the key, and says how
to take it out.
