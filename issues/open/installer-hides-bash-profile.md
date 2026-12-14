# The installer stops bash from reading `~/.profile`

Level: medium
Confirmed: no

## Where

`install/install.sh`, line 31 at 599642f.

## What happens

On a Mac with bash, the installer makes `~/.bash_profile`. Bash reads only the
first of that, `~/.bash_login` and `~/.profile`, so settings in the other two
stop working.

## How to see it

1. With `HOME` set to a scratch directory that has only a `.profile`, run the
   installer with `SHELL=/bin/bash` and stand-ins for the tools.
2. `bash -lc` no longer sees what `.profile` sets.

## What should happen

The line goes into the file that bash already reads.
