# A token in a connection's address is published

Level: medium
Confirmed: no

## Where

`gitAddress` in `src/githubaddress.ts`; `connectionCreate` in
`src/verbs/connection.ts`.

## What happens

An address such as `https://x-access-token:<token>@github.com/...` is kept as
it is. If a connection is added with one, it becomes the `location` in the
public profile. The user's own address is not affected: `repository init`
refuses one with a password, and `publicAddress` takes it out of what people
are given.

## How to see it

1. Give `connection create` an address with a made-up user and password in it.
2. Read the `connection` line in the profile.

## What should happen

The address is refused, or the credentials are taken out.
