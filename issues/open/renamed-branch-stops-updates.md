# A renamed default branch stops updates with no warning

Level: medium
Confirmed: no

## Where

`update` in `src/git.ts`.

## What happens

When a connection renames its default branch and deletes the old one, the
fetch removes the upstream, and `update` returns as if the repository were
empty. The old content stays, the time of the fetch is new, and there is no
warning.

## How to see it

1. In a connection's repository, rename `main` to `trunk`, make it the default
   and publish something new.
2. Fetch. The new content does not come, and nothing says why.

## What should happen

The fetch follows the new default branch, or warns.
