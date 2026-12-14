# Publishing fails when about 9,000 files change at once

Level: medium
Confirmed: no

## Where

`commit` and `changes` in `src/git.ts`.

## What happens

Every path is an argument to git, and the output of `git status` is held to 1
MB. 8,002 files published. 9,502 failed with `E2BIG`, and 11,002 with
`ENOBUFS`. An upgrade changes every file at once, so that is where it happens.
Windows allows shorter commands and was not tried.

## How to see it

1. Make 9,500 small items, and publish.

## What should happen

The number of files does not matter: give git the paths on standard input, and
read its output as it comes.
