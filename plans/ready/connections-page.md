# Connections page

After: read-anonymously

## Goal

A page in the app where you set up your connections and test both sides of
using them. Can everyone read what you publish? Can you publish? Can you read
each of your connections? It says what is wrong and what to do, for all of
them at once, without waiting for a fetch or a publish to fail first.

## Design

This plan builds on read-anonymously. Reading has one way, so the page has
one thing to test for each connection, and nothing to choose.

### The page

1. A new page, `#/connections`, is linked from the top of the app as
   "Connections", next to "Preferences". `usePage` gets `connections`.
2. **Your repository** shows the address of `origin` and the branch you
   publish to. "Test publishing" runs `repository test`, and shows each
   check the way the troubleshooting dialog does.
3. **Your connections** is a table with these columns:
   1. Name.
   2. Address.
   3. When it was last fetched.
   4. A result, empty until tested.

   Each row has the following:
   1. "Test", which runs `connection troubleshoot` and opens its checks
      under the row.
   2. "Remove".

   "Test all" tests them in turn, one at a time, so that a long list does
   not open many connections to GitHub at once. A row shows "Testing…"
   while it runs.
4. **Add a connection** is the form that is in the "Add connection" dialog
   now, on the page itself.
5. **Hosts** lists each host that your repository or a connection is on,
   which today is GitHub, and whether this computer can reach it. The
   git-hosts plan adds hosts to this list.
6. The left column of the main page keeps its list of connections. Its
   "Add" button becomes a link to the page's form. "Troubleshoot" beside a
   connection becomes a link to the page, which tests that connection when
   it opens. The troubleshooting dialog goes: the page takes its place.

### `repository test`

A new verb, thing `repository`, action `test`. `changes` is false and
`network` is true. It changes nothing in `me/` and on the host. It returns
checks in the same shape as `connection troubleshoot`, from
`src/troubleshoot.ts`:

1. **Everyone can read it.** The address of `origin` is read without a
   sign-in, as read-anonymously reads a connection. When this fails, the
   repository is private or the address is wrong, and nobody can read what
   you publish.
2. **You can publish to it.** `git push --dry-run origin HEAD` is run with
   the sign-in that `repository publish` uses. It signs in and asks the host
   for permission to write, and sends nothing. When it is refused, the advice
   names the three ways to sign in that the README gives.
3. **Nothing is waiting.** This check counts the commits that are not
   pushed, and the files that are changed and not published. When there are
   any, it says so as a note, not a problem.

`nntp2 repository test` prints the checks as `connection troubleshoot`
does.

## Steps

1. `repository test`, in `src/troubleshoot.ts` and `src/verbs/repository.ts`,
   with the command and the route.
2. The page, with its four sections, and the link at the top.
3. The left column's links, and taking out the troubleshooting dialog.
4. The documents.

## Tests

1. **`repository test`**, against a local bare repository:
   1. When everything works, all three checks pass.
   2. With a pre-receive hook that refuses, the push check fails, and
      nothing is pushed.
   3. With an address that does not exist, the read check fails.
   4. With a commit that is not pushed, there is a note.
2. **"Test all"** tests the connections one at a time, and shows each
   result in its row.
3. **Removing a connection** from the page asks first, as it does now.
4. **The page** passes the accessibility tests, with a heading for each
   section and the results announced.

## Docs and skills

1. **README:** "The local app" and the command list. "Following someone"
   points to the page.
2. **Other documents:** `docs/walkthrough.md`, which opens the page and
   tests Brian's connection to Phil, and `site/verbs.ts`.
3. **Skills:** app, connections, front-end and verbs.

## Done when

1. As Brian, opening "Connections" and pressing "Test publishing" and
   "Test all" shows every check passing.
2. Changing Brian's `origin` to a repository he cannot write to makes "You
   can publish to it" fail, with advice.
3. `npm run check` passes.
