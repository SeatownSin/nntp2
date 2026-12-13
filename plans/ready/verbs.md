# Verbs

After: front-end-state

## Goal

Everything a user can do is a verb, named by a thing and an action and
defined once in `src/verbs/`. Each can be run as `nntp2 <thing> <action>`,
with `--json` for a script, and called as `/api/<thing>/<action>` by the
app, and both give the same result. The rules are in the
[verbs skill](../../.claude/skills/verbs/SKILL.md).

A library for other code to import is not part of this.

## Design

### The verbs

| Verb | Reads or changes | Input | Result | Command now | Route now |
|------|------------------|-------|--------|-------------|-----------|
| `identity create` | changes | none | `Status` | `keygen` | `POST /api/keygen` |
| `identity show` | reads | none | `Status` | `profile` | `GET /api/status` |
| `identity set` | changes | `handle`, `bio`, each optional | `Status` | `profile --handle --bio` | `POST /api/profile` |
| `repository init` | changes | `location` | `Status` | `init` | `POST /api/init` |
| `repository verify` | reads | none | the problems found, by tree | `verify` | none |
| `repository changes` | reads | none | `PublishState` | inside `publish` | `GET /api/publish` |
| `repository publish` | changes | `confirm` | `PublishState` | `publish` | `POST /api/publish` |
| `connection list` | reads | none | `Connections` | none | `GET /api/connections` |
| `connection create` | changes | `location`, `alias`, `key` | `Connections` | `connect` | `POST /api/connections` |
| `connection remove` | changes | `name`: a name or a public key | `Connections` | `disconnect` | `POST /api/connections/remove` |
| `connection pull` | changes | none | `Connections` | `pull` | `POST /api/connections/refresh` |
| `feed show` | reads | none | `Feed` | none | `GET /api/feed` |
| `post create` | changes | `title`, `text`, `images` | `key` and `Feed` | `post` | `POST /api/posts` |
| `reply create` | changes | `ref`, `text` | `key` and `Feed` | `reply` | `POST /api/replies` |
| `reaction create` | changes | `ref`, `emoji` | `key` and `Feed` | `react` | `POST /api/reactions` |
| `reaction remove` | changes | `ref`, `emoji` | `Feed` | `react --remove` | `POST /api/reactions/remove` |
| `item edit` | changes | `ref`, `title`, `text` | `key` and `Feed` | `edit` | `POST /api/items/edit` |
| `item remove` | changes | `ref` | `Feed` | `remove` | `POST /api/items/remove` |
| `file get` | reads | `author`, `name` | the bytes of an image | none | `GET /api/files/<public key>/<name>` |

1. `identity` is who the user is: the key, the handle and the bio, and how
   far setting them up has got. `identity show` gives the `Status`, which
   holds all of it, so there is no separate verb for the status or for the
   profile. The profile stays a file in the [format](../../docs/format.md).
   It also holds the connections, which have verbs of their own.
   `repository` is the content repository as a whole: cloning it, checking
   it and publishing it.
2. No verb reads or writes the secret. A key that exists already is copied
   into place by hand, as now.
3. Every command and every route gets the new name. The old ones go, with
   no second spelling left behind.
4. A verb that signs an item gives its `key` beside the feed, because the
   command prints it. The `Feed` moves to a `feed` field in what those
   routes send.
5. `connection pull` uses the network and changes the copies, so it is a
   verb that changes, though it changes nothing of the user's own.
6. `connection remove` takes `name` on both sides, where the route took
   `key`.
7. `file get` is `GET /api/file/get/<public key>/<name>`, so that an `img`
   can name it. As a command it writes the image to standard output, or to
   `--out <path>`.

### In the code

1. `src/verbs/<thing>.ts` exports one object for each verb of that thing:
   `thing`, `action`, `changes` (true or false), `input`, a function that
   checks a plain object and gives the typed input or throws `Refused`, and
   `run`, which takes the paths and the input and gives the result.
   `src/verbs/index.ts` exports the list of them all.
2. `Refused` is an error the user can fix. A route answers it with 400 and
   a command exits with `1`. Anything else thrown is a 500. A command still
   exits with `2` when its arguments cannot be turned into an input at all.
3. `app/api.ts` finds the verb from the path and the method, reads the
   body as the input, and sends the result. It keeps the origin check, the
   body limits, the headers on a file, and adding `branch` to a `Status`.
4. `src/cli.ts` keeps, for each verb, how to read its arguments and how to
   print its result as text. With `--json` it prints the result as JSON on
   standard output, and an error as `{ "error": "<message>" }` on standard
   error, with the same exit codes. `nntp2 <thing>` alone lists that
   thing's actions.
5. `repository init` and `identity create` refuse at the wrong stage on both
   sides, as their routes do now.
6. As text, `feed show` prints each thread with replies indented under
   what they answer: the author's name, the time and the key on one line,
   then the text. `identity show` prints the public key, the handle, the
   bio, where the content repository is, and the next setup step if one is
   left. `connection list` and `repository changes` print what `connect`
   and `publish` already print about the same things.

## Steps

1. Write `src/verbs/` with the verbs that both sides have today, moving
   each check out of `src/cli.ts` and `app/api.ts`. Add the shapes to
   `src/views.ts`.
2. Make `app/api.ts` call the verbs, with the old paths. `npm run check`
   passes with no test changed, which shows that nothing moved by mistake.
3. Make `src/cli.ts` call the verbs, with the old command names. The same
   holds for `test/cli.test.ts`.
4. Rename the routes, in `app/api.ts`, `app/web/api.ts`,
   `app/web/Markdown.ts`, `scripts/sim.sh`, `scripts/walkthrough.ts` and
   the tests.
5. Rename the commands, in `src/cli.ts`, the tests, and every message that
   tells the user to run one, such as "run `nntp2 publish`".
6. Add the verbs and the sides that are missing: `repository verify` as a
   route, and `repository changes`, `connection list`, `feed show` and
   `file get` as commands.
7. Add `--json` to every command.

## Tests

1. `test/verbs.test.ts` runs each verb against a temp content repository:
   what it gives, and each input it refuses.
2. One test walks the list of verbs and checks that each has a route with
   the right method and a command, so a verb cannot be added to one side
   alone.
3. For each verb, the command with `--json` prints what the route sends.
4. `test/server.test.ts` and `test/cli.test.ts` keep what belongs to their
   side: the origin check, the secret never in a response, body limits,
   file headers, exit codes, and asking before a publish.
5. An old name, such as `nntp2 connect` or `POST /api/posts`, is refused.

## Docs and skills

1. The verbs skill loses "Not built yet".
2. The commands skill keeps what is about the store, git and images, and
   loses what the verbs skill now says. It names commands by their new
   names, and "Where code goes" names `src/verbs/`.
3. "The API" in the app skill names the new routes and points at the verbs
   skill.
4. The README's file list gains `src/verbs/`, and its list of commands and
   every command it shows take the new names and `--json`.
5. `docs/walkthrough.md` and the other skills take the new names wherever
   they show a command.
6. `app/web/queries.ts`, which [front-end-state](front-end-state.md)
   writes, takes the `feed` field from the routes that sign an item.

## Done when

`nntp2 feed show --json` prints what `GET /api/feed/show` sends, every verb
in the table has a command and a route, no old name is left in the code or
the documents outside `plans/done/`, and `npm run check` passes.
