---
name: structure
description: Read this when you decide where a file, a setting or a piece of state belongs, when you change the file format, or when a change could break how someone already uses nntp2.
---

# Structure

## Alpha

nntp2 is in alpha.

1. Do not give up simplicity, ease of development or anything else for
   backward compatibility. Change or remove a command, a setting, a route, a
   default or a directory when that makes the code better. Do not add a
   fallback, an old name that still works or a warning period: each is code
   to keep and test for very few users.
2. When a change stops an existing setup from working, make the error say
   what to do.
3. The format of the content is the exception. A change to what is accepted
   can have a migration, which is a changeset, as "Changing the format" below
   says. Making them now tests the migration process before many people
   depend on it.
4. This is about compatibility, and never a reason to lose someone's key or
   content.

## Two kinds of repository

1. The code repository, `nntp2`, holds tools: the authoring commands and the
   reader. It holds nothing about any particular person.
2. A content repository holds one person's identity and content. Everything
   that is specific to you goes in yours. Everything specific to a connection is
   in theirs.
3. Most users never change the code repository. They install it, and work
   only in their content repository. Write the tools and their messages for
   that user.

## What goes where

1. Before adding a file or a setting, ask: "Would this be different for a
   different person?" If yes, it belongs in a content repository. If it
   would be the same for everyone, it belongs in the code repository.
2. These belong in the content repository: the profile, the handle, the
   connections, every item, and the private key file. The key file is in
   the working directory and is ignored by git. See
   the [keys-and-encryption skill](../keys-and-encryption/SKILL.md).
3. These belong in the code repository: source, tests, default
   configuration and documentation.
4. `config/default.json` holds only values that suit everyone, such as the
   directory names `me` and `connections`. Never put a public key, a handle,
   a repository URL or a connection in the code repository's configuration.
5. `config/local.json` is for facts about one machine, such as a different
   path. It is ignored by git. It is not a place for identity either.
6. `me/` and `connections/` sit inside the code repository's directory only
   as a convenient place for checkouts. The code repository ignores them.
7. `.update/` holds the packages of a new version until they are put in place.
   It is a cache: it can be deleted at any time, and each update empties it
   first.

## Settings and secrets

1. Read every setting that is not a secret through the
   [`config`](https://www.npmjs.com/package/config) module, in
   `src/config.ts`: a path, a port, a branch, a limit. Give it a default in
   `config/default.json`, a name in
   `config/custom-environment-variables.json` if it can be set from the
   environment, and a row in the table under "Configuration" in the
   [README](../../../README.md). One place then says what can be set and
   what it is when nobody sets it.
   A setting that only the server or a script uses is a function there, not a
   field of `Config`, so that a bad value does not stop every command. A
   shell script asks `src/config.ts` for it, as `scripts/sim.sh` does.
2. Do not read `process.env` for a setting anywhere else. A setting read
   that way has no default anyone can find and is in no table.
3. Never put a secret in `config/`, in `default.json` or in `local.json`.
   The `config` module will print and merge whatever it holds, and
   `default.json` is committed.
4. The user's secret stays in the key file, as the
   [keys-and-encryption skill](../keys-and-encryption/SKILL.md) says, and
   nowhere else.
5. Any other secret, such as a GitHub token, goes in `.env` at the root of
   the code repository, which git ignores. Add its name to `SECRETS` in
   `src/config.ts`, and to `.env.example` with a short comment and no value.
   `loadSecrets` puts it in `process.env`. Do not add it to `Config`, which
   gets printed and passed around.

## Content repositories outlive the tools

A user can upgrade the code repository, switch to another version, or use a
different tool altogether, and their content repository keeps working.

1. The file format is the contract. It is defined in
   [docs/format.md](../../../docs/format.md). Code follows the format, never the
   reverse.
2. A content repository must be complete by itself. Do not make it depend on
   a file, a setting or a version of the code repository.
3. Keep no state about content outside content repositories. Anything the
   tools store elsewhere must be a cache that can be deleted and rebuilt
   from the content repositories alone.
4. Derived files in a content repository, such as `index.json`, must be
   rebuildable from the signed files. A tool that finds one missing or
   stale rebuilds it.
5. Do not write tool-specific files into a content repository. If a tool
   needs to remember something about a person, it is either part of the
   format, and goes in `docs/format.md`, or it is a cache.

## Changing the format

1. Ignore headers you do not know. A newer tool may have written them.
2. Preserve what you do not understand. When a tool rewrites the profile, it
   keeps unknown headers. It never rewrites an item: an edit is a new
   version. The one exception is an upgrade to a newer format, below.
3. Add to the format by adding an optional header or a new `type`. Files
   written before the change must still be valid after it.
4. A change that makes old readers misread new files needs a new value in
   the `nntp2` header, and a changeset. A reader that has not updated treats
   the new files as missing and says to update, so make such a change only
   when rule 3 cannot do it. "Changing the format" in the
   [format](../../../docs/format.md) lists what no version may change.
5. Change `docs/format.md` in the same commit as any change to what the
   code reads or writes.

### Changesets

A changeset takes one file from one format version to the next. `readSigned`
in `src/signed.ts` runs the ones an older file needs, in memory, so the rest
of the code knows only the newest format. `upgradeOwn` in `src/own/upgrade.ts`
writes the result, when the user asks.

1. Each is a file in `src/changesets/` named for the version it leads to:
   `2.ts` goes from 1 to 2. Never add a shortcut across several versions. It
   would be a second way to the same place, and the two would differ.
2. Never delete a changeset, and never change one that is on `main`. Two
   people would otherwise have different files that both say version 2. Put a
   mistake right in the next one.
3. Make it a pure function of the file: no clock, no random numbers, no
   other file, no network and no Node module. Import only types, and only
   from `src/signed.ts`. An `Item` or a `Profile` follows the newest format,
   and an old changeset must not change when they do.
4. Keep every header it does not know, and lose nothing the user wrote.
   Never change `id`, `version`, `nntp2` or `author`: `readSigned` throws.
5. It sees a private item twice: the outer one, as any item, and the whole
   one once it is opened, with the outer `id`, `version` and `created` joined
   to the inner headers and body. Leave the body of an item with the type
   `application/x-nntp2-private` alone, and never change a `to` header:
   `forward` in `src/signed.ts` throws. The people who can open the item stay the same, so
   another `to` would name the wrong ones. The bytes of the slots cannot
   change here: that needs a new `type`, as the
   [keys-and-encryption skill](../keys-and-encryption/SKILL.md) says.

To add one:

1. Write `src/changesets/<version>.ts` and add it to the end of `CHANGESETS`.
   `FORMAT` is the length of that list plus 1, so it follows.
2. Give `what` one sentence that a user understands. The page that offers
   the upgrade shows it.
3. Change the reading and writing code and the format document.
4. When the version is final, run `node scripts/format-fixtures.ts` and
   commit `test/formats/<version>/`. Never change or delete what is in
   `test/formats/`: `test/formats.test.ts` fails when a released changeset
   no longer gives what it did.
