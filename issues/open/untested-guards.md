# Guards that can be removed with no test failing

Level: medium
Confirmed: no

## Where

See the list.

## What happens

Each of these was removed or broken, and the tests still passed.

1. `wx` in `writeOwnItem`, `src/own/items.ts`, which stops an edit from
   replacing a version that cannot be read.
2. `-- ...paths` in `commit`, `src/git.ts`, which keeps other staged files out
   of a publish.
3. Reading each file back before an upgrade writes it, `src/own/upgrade.ts`.
4. `!v.isFile()`, and `isDirectory()` for `files/`, in `src/tree.ts`, and
   `isFile()` in `readFile`.
5. The question before Homebrew is installed, and the check that its download
   worked, `install/install.sh`.
6. `GIT_TERMINAL_PROMPT`, `BatchMode=yes` and `GCM_INTERACTIVE`, `src/git.ts`.

## How to see it

1. Break one, and run `npm test`.

## What should happen

Each has a test that fails without it.
