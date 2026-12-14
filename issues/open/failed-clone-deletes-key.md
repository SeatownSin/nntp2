# A clone that fails deletes a key made while it ran

Level: high
Confirmed: no

## Where

`initRepository` in `src/own/repository.ts`.

## What happens

`claimDir` looks at `me/` once, before the clone. Git makes `me/.git` at once,
so while the clone runs the status is already `no-key`, and the setup page
offers to create an identity. If the clone then fails, the cleanup deletes all
of `me/`, with the new key and profile. Two `repository init` at once can also
delete each other's work.

## How to see it

1. Set `GIT_SSH_COMMAND` to a script that sleeps for 6 seconds and then fails,
   and start the app with an empty `me/`.
2. Send `repository init` with an `ssh://` address.
3. After 2 seconds, send `identity create` and `identity set`. Both work.
4. When the clone fails, `me/` is gone.

## What should happen

A key is never deleted. Cloning beside `me/` and renaming it into place at the
end would do it. A lock in git's directory cannot, because there is none yet.
