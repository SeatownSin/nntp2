# A token in an address is copied out and published

Level: medium
Confirmed: no

## Where

`gitAddress` in `src/githubaddress.ts`; `connectionCreate` in
`src/verbs/connection.ts`; `CopyMyInfo` in `app/web/Profile.tsx`.

## What happens

An address such as `https://x-access-token:<token>@github.com/...` is kept as
it is. If `me/` was cloned with one, "Copy my connection info" puts the token
in the line that the user sends to people. If a connection is added with one,
it becomes the `location` in the public profile.

## How to see it

1. Give `connection create` an address with a made-up user and password in it.
2. Read the `connection` line in the profile.

## What should happen

The address is refused, or the credentials are taken out.
