# Connections page

After: read-anonymously

## Goal

A page in the app where you set up the people you read, and test that you can
read each of them. It says what is wrong and what to do, for all of them at
once, without waiting for a fetch to fail first.

## Design

This plan builds on read-anonymously. Reading has one way, so the page has
one thing to test for each connection, and nothing to choose.

The page is about other people only. Where you publish, and testing it, is on
your profile page, in the where-you-publish plan.

### The page

1. A new page, `#/connections`, is linked from the top of the app as
   "Connections", next to "Preferences". `usePage` gets `connections`.
2. **Your connections** is a table with these columns:
   1. Name.
   2. Address.
   3. When it was last fetched.
   4. A result, empty until tested.

   Each row has the following:
   1. "Test", which runs `connection troubleshoot` and opens its checks
      under the row.
   2. "Remove".

   "Test all" tests them in turn, one at a time, so that a long list does
   not open many connections to one host at once. A row shows "Testing…"
   while it runs.
3. **Add a connection** is the form that is in the "Add connection" dialog
   now, on the page itself.
4. The left column of the main page keeps its list of connections. Its
   "Add" button becomes a link to the page's form. "Troubleshoot" beside a
   connection becomes a link to the page, which tests that connection when
   it opens. The troubleshooting dialog goes: the page takes its place.

## Steps

1. The page, with its two sections, and the link at the top.
2. The left column's links, and taking out the troubleshooting dialog.
3. The documents.

## Tests

1. **"Test all"** tests the connections one at a time, and shows each
   result in its row.
2. **Removing a connection** from the page asks first, as it does now.
3. **The page** passes the accessibility tests, with a heading for each
   section and the results announced.

## Docs and skills

1. **README:** "The local app". "Following someone" points to the page.
2. **Other documents:** `docs/walkthrough.md`, which opens the page and
   tests Brian's connection to Phil.
3. **Skills:** app, connections and front-end.

## Done when

1. As Brian, opening "Connections" and pressing "Test all" shows every check
   passing.
2. After one connection's address is changed to one that is not there, "Test
   all" shows what is wrong in that row, and the others pass.
3. `npm run check` passes.
