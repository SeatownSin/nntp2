# Commands to copy do not quote paths, and go on after a failed `cd`

Level: medium
Confirmed: no

## Where

`app/web/Profile.tsx`, lines 71, 259 and 325 at 599642f.

## What happens

When the path of `me/` has a space in it, the `cd` fails and the rest of the
block runs wherever the terminal is. The commands that remove another profile
then commit and push what is staged in that other repository. The ones that
copy a backed-up key put the secret in the wrong directory.

## How to see it

1. Have `me/` in a folder with a space in its name, with another user's
   profile in it.
2. Copy the commands from the warning, and paste them in a terminal that is in
   another repository with something staged.

## What should happen

Paths are quoted for a shell, and the commands are joined with `&&`.
