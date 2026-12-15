# Checks that protect the key and the content have no test

Level: medium
Confirmed: yes

## Where

`src/own/` and `src/connections.ts`.

## What happens

Each of these checks works today. With all of them removed at once, `npm test`
still passes, so a later change could lose one unseen.

1. A publish stops when git does not ignore the key file (`checkKeyIgnored` in
   `keyfile.ts`). Only "git tracks it" is tested.
2. `wx` for the key file (`createKeyFile` in `keyfile.ts`). Without it, two
   `identity create` at once both succeed, and one key replaces the other.
3. `wx` for an item (`writeOwnItem` in `items.ts`). Without it, writing a
   version that is there replaces its text.
4. A post that fails leaves an image that was there before it
   (`writeOwnPost` in `items.ts`). Without the check, it deletes the image of
   another post.
5. The check of the id in `removeOwnItem` and `removeOwnVersion`
   (`items.ts`). Without it, the id `..` deletes all of `me/`, with the key.
   The verbs refuse such an id first.
6. Reading each file back before an upgrade writes it (`upgradeOwn` in
   `upgrade.ts`). Without it, a faulty changeset replaces a good file with one
   that does not read.
7. A profile in someone's directory must be signed by them (`readProfile` in
   `connections.ts`). Without it, Brian's profile, put in Phil's directory, is
   shown as Phil's.

## How to see it

1. Remove one, and run `npm test`.

## What should happen

Each has a test that fails without it.
