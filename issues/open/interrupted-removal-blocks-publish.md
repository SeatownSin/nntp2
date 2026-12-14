# A publish stopped after a removal is staged never works again

Level: medium
Confirmed: no

## Where

`commit` in `src/git.ts`.

## What happens

If a publish that includes a removal stops between `git add` and `git commit`,
the path is in neither the directory nor the index. Every later publish fails
with `pathspec ... did not match any files`, until the user runs `git reset`.
A user's own `git rm` should do the same.

## How to see it

1. Publish a post, and remove it.
2. Make the commit fail once, with a `prepare-commit-msg` hook that exits with
   1.
3. Remove the hook, and publish again.

## What should happen

Publishing again finishes the work, as it promises.
