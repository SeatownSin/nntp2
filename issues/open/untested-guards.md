# Guards that can be removed with no test failing

Level: medium
Confirmed: no

## Where

See the list.

## What happens

Each of these was removed or broken, and the tests still passed.

1. `-- ...paths` in `commit`, `src/git.ts`, which keeps other staged files out
   of a publish.
2. `isDirectory()` for `files/`, and `isFile()` in `readFile`, in
   `src/tree.ts`.
3. The question before Homebrew is installed, and the check that its download
   worked, `install/install.sh`.

## How to see it

1. Break one, and run `npm test`.

## What should happen

Each has a test that fails without it.
