# Cloning your repository fails after 60 seconds

Level: medium
Confirmed: no

## Where

`gitAsync` in `src/git.ts`.

## What happens

The limit is on the whole time, and not on the time with no progress. A large
repository or a slow connection fails every time, with a message that does not
mention time. A push uses the same function.

## How to see it

1. Serve a good repository over SSH with a stand-in that sleeps for 63 seconds
   first.
2. Run `nntp2 repository init`. It fails, and `me/` is removed.

## What should happen

A clone or a push that is making progress goes on, and one that is stopped
says why.
