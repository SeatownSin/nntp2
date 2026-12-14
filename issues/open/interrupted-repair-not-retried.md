# A repair of `me/` that is stopped is never tried again

Level: medium
Confirmed: no

## Where

`keepOwnBytes` in `src/own/bytes.ts`; `keepBytes` in `src/git.ts`.

## What happens

`keepBytes` writes its line in git's attributes first, and later takes the
line as proof that the files were repaired. If it stops in between, files
whose line endings git changed keep failing verification. The content is safe
in git.

## How to see it

1. Clone with `core.autocrlf=true`, and copy the key in.
2. Have `.git/index.lock` there during the first command that changes
   something, and then remove it.
3. Every later command fails at the profile.

## What should happen

The repair runs until it has finished once.
