---
name: verbs
description: Read this when you add or change something the user can do, in `src/verbs/`, as a command in `src/cli.ts` or as a route in `app/api.ts`.
---

# Verbs

A verb is one thing a user can do. It is named by two words: the thing it
acts on and the action, as in `connection create` or `repository publish`.
The verbs are the whole of what nntp2 does for a user. The command line and
the local app's API are two ways to call them, and a script is a third.

## Names

1. Name a verb `<thing> <action>`. The thing is a singular noun:
   `connection`, `post`, `identity`. Many kinds of things will be added, and
   an action alone runs out of names: removing an item and removing a
   connection are both `remove`.
2. Use the same action for the same kind of act on every thing: `list` for
   all of them, `show` for one, `create`, `set` for changing a thing there
   is only one of, `edit` for a new version, `remove`. A person who knows
   `connection list` can then guess the next one. Give an act its own word
   only when none of these fit, as with `pull` and `publish`.
3. Put a verb under the thing it acts on, not the thing it is used with.
   `item edit` works on a post or a reply, so it is not under `post`.
4. Name a thing for what it is to the user, not for the file it is kept
   in. The handle and the bio are in the profile, and to the user they are
   part of who they are, so the verb is `identity set`.
5. Give each verb one name. Do not add a short form or a second spelling.
   Two names for one act have to be kept the same forever.

## One verb, defined once

1. Define a verb once, in `src/verbs/<thing>.ts`, with its name, the input
   it takes, the result it gives and the errors it refuses with. A check
   written once for the command and once for the route drifts, and then
   the same input is accepted one way and refused the other.
2. Put in the verb everything that decides what happens: the checks on its
   input, the checks on the user's state, and the calls to `src/store.ts`,
   `src/connections.ts` and `src/tree.ts`. A verb takes its paths as an
   argument, as those files do.
3. A verb's input and result are plain data that can be written as JSON.
   Their shapes are in `src/views.ts`. The one exception is `file get`,
   which gives the bytes of an image.
4. A verb that changes something gives the new state in its result, so a
   caller never needs a second call to catch up.

## The two ways in

1. A command and a route are both thin: each turns what it was given into
   the verb's input, calls the verb, and prints or sends the result. It
   decides nothing. Neither calls the other. A route that ran the command
   would start a process for each request and read its result back from
   text.
2. What differs between them is only the form. A command reads an image
   from a file path and a route takes it in the body, and both hand the
   verb bytes.
3. Every verb has a command and a route. A verb with only one is a thing
   that a script or the app cannot do.
4. The command is `nntp2 <thing> <action>`. The action is a word, never an
   option: each action takes its own arguments, and options are for what
   changes how an action runs, such as `--alias`.
5. Every command takes `--json` and then prints the verb's result as JSON,
   the same shape the route sends. Without it, the command prints text for
   a person. A script must never have to read that text.
6. The route is `/api/<thing>/<action>`, with `GET` for a verb that only
   reads and `POST` for one that changes something.
7. `repository publish` must have `confirm: true` in its input, and refuses
   without. The route takes it from the body. The command sets it after
   `--yes` or after the user answers at the terminal. Publishing is
   permanent, so no way of calling the verb may publish by default.

## Not built yet

There is no `src/verbs/`. `src/cli.ts` and `app/api.ts` each check their
own input and call `src/store.ts` themselves. Commands are one word, such
as `nntp2 connect`, and routes have other names again. Three verbs have no
command, one has no route, and no command takes `--json`. The work is
[plans/ready/verbs.md](../../../plans/ready/verbs.md). Until it is built,
[commands](../commands/SKILL.md) and [app](../app/SKILL.md) say how the two
sides work.
