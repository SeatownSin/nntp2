# Small faults in the installer and the scripts

Level: low
Confirmed: no

## Where

`install/`, `scripts/`.

## What happens

1. `get.sh` cannot go on from a clone whose files were never checked out.
   Every run ends with `install/install.sh: No such file or directory`.
2. `get.sh` updates the checkout around `NNTP2_DIR` when that is an empty
   folder inside one.
3. If `gh auth setup-git` fails once, the installer never runs it again.
4. A `~/.zshrc` that cannot be written ends the installer before the sign-in.
   With `ZDOTDIR` set, the line goes into a file that zsh does not read. A
   space in the path of `mise` breaks the line.
5. The installer asks for Homebrew when git, gh and mise are all there.
6. `experiment start` says "Not touching it" and then deletes the user's
   directory, when `me/` there has files and is not a repository.
7. `experiment start` with a name already in use keeps the first user's
   checkout and key.
8. `experiment reset` deletes a branch that was there before the experiment.
9. `worktree.sh` works on the repository of the directory it is run from, and
   not on its own.
