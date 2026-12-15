# Read anonymously

## Goal

Everyone's content is read the same way: anonymously, over HTTPS, with no
sign-in of any kind. The git mode, its switch and `--git` go away, and so does
trying one way of signing in after another. Signing in is only for writing
to your own repository.

## Design

The principle is in the README, under "Reading and publishing": content
repositories are public, privacy comes from encryption as in private-posts,
and nothing reads content through a sign-in that a central server gives.

### Reading

1. Cloning, peeking at and fetching a connection, `connection find` and
   `connection troubleshoot` all read without a sign-in.
   1. Each run of git that reads gets `credential.helper=` with an empty
      value, which clears every helper, including gh's.
   2. It also gets the settings in `NEVER_ASK` and no token.
   3. A repository that asks for a sign-in fails at once, with: "This
      repository asks for a sign-in. Content repositories must be public."
2. An address on github.com in SSH form is read over HTTPS, with
   `url.https://github.com/.insteadOf` for `git@github.com:` and
   `ssh://git@github.com/`, for that one run of git. The address in the
   profile does not change. An address on any other host is read as it is
   written, still with no sign-in. The git-hosts plan can add more hosts
   to the list.
3. Listing an account's repositories for `connection find` asks GitHub's API
   with no sign-in only. When GitHub's hourly limit is reached, it says so and
   says when to try again, from the `x-ratelimit-reset` header.
4. These go:
   1. `GitMode`, `Way`, `WAYS`, `wayEnv`, `reach` and the `mode` parameters.
   2. `ghJson` and `ask`, in `src/github.ts`.
   3. `--git`.
   4. The `git` field of the verbs, which input refuses from now on as a
      field it does not know.
   5. `app/web/GitMode.tsx`, `useGitMode`, and the `gitMode` stored in the
      browser.

### Publishing

1. `repository publish` still runs a plain `git push` to `origin`, signed in
   however git on this computer is: an SSH key, gh as git's credential
   helper, or the token in `.env`. Nothing tries a second way.
2. The token in `.env` is used for pushing to your own repository and nothing
   else. `.env.example` says so.
3. `repository create` still uses gh.

### Troubleshooting

1. `connection troubleshoot` tests the following, and nothing else:
   1. Whether git is installed.
   2. Whether GitHub can be reached, for an address on GitHub.
   3. Whether the address can be read without a sign-in.
   4. Whether the profile is there.
   5. The copy on this computer.
2. The tests of gh, of the token and of each way go.
3. The advice for "not found" becomes: "Open the address in a browser while
   signed out. If nothing is there, the address is wrong, or the repository
   was renamed or is private. Content repositories must be public: ask its
   owner."

## Steps

1. `src/git.ts`: add an `anonymousEnv` for reading, use it in `clone`,
   `peek`, `update` and `readProblem`, and take out the modes.
2. `src/github.ts`: list repositories with the web API alone, with the
   hourly limit in the message.
3. `src/connections.ts`, `src/verbs/connection.ts`, `src/verbs/input.ts` and
   `src/cli.ts`: take out `mode`, `git` and `--git`.
4. `src/troubleshoot.ts`: the checks above.
5. `app/`: take out the switch, the hook, the `git` sent with requests and
   the stored mode.
6. The documents.

## Tests

1. Reading a connection with stand-ins for `gh` and `ssh` on `PATH` and a
   token in the environment: none of them is run, and no credential helper
   is asked.
2. A GitHub address in SSH form is read over HTTPS, and the profile keeps the
   SSH form.
3. A repository that asks for a sign-in fails with the message above, with
   no prompt, using a local HTTP server that answers 401.
4. `connection find` by username when the API answers 403 with a rate-limit
   header: the message says when to try again.
5. `repository publish` still uses the token for the push. That test stays
   as it is.
6. Input with a `git` field is refused.
7. `connection troubleshoot` lists only the checks above, for an address
   that works, one that is not found and one that asks for a sign-in.
8. The app: no switch in the header or in "Add connection", and no `git` in
   any request.

## Docs and skills

1. **README:**
   1. "Without the GitHub command-line tool".
   2. The `connection pull` item that describes `--git`.
   3. "The local app", for the top of the page.
   4. "A GitHub token".
2. **Other documents:** `.env.example`, `docs/walkthrough.md`, which clicks
   the switch, and `site/verbs.ts`.
3. **Skills:** app, commands, connections, front-end and verbs.

## Done when

1. With gh signed out, no token and no SSH key, the app adds and fetches Phil
   by his `git@github.com:` address.
2. Publishing still works with the sign-in that git has.
3. `npm run check` passes.
