# A key under a linked directory counts as outside `me/`

Level: low
Confirmed: no

## Where

`inside` in `src/own/keyfile.ts`.

## What happens

The check compares paths as text. If `me.dir` goes through a symbolic link and
`identity.keyFile` is the real path inside it, the key counts as outside. The
app says that git ignores it, and no `.gitignore` is written. A publish does
not send the key, but `git add -A` by the user would.

## How to see it

1. Make a link to the directory that holds `me/`.
2. Set `me.dir` through the link, and `identity.keyFile` to the real path.
3. Create an identity. `git status` shows `identity.key` as untracked.

## What should happen

Both paths are made real before they are compared.
