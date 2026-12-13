---
name: front-end
description: Read this when you write, change or test a React component, a hook or a style in `app/web/`, or decide where the front end holds a piece of state.
---

# Front end code

What the front end shows and what it must never do is under "The front end"
in the [app skill](../app/SKILL.md). This skill says how its code is built.
Which browser features to use is in the [web-platform skill](../web-platform/SKILL.md).

## Components

1. Write every component as a function. Queries and state reach a component
   through hooks, and hooks work only in a function.
2. Read data in the component that shows it, with a query hook. Two
   components that use the same hook share one copy, so there is no need to
   read it in a parent and pass it down through components that do not use
   it.
3. Keep a component mostly markup. When the logic in one grows past about
   half a screen, some 25 lines, or a second component needs it, move it to
   a hook in its own file, named for what it does, such as `useCompose`.
   Markup is easy to read when little else is around it, and a hook can be
   tested without drawing anything.
4. A hook returns values and functions and no markup. Logic that needs no
   React, such as a check on a line of text, is a plain function instead.
5. Do not pass a callback up so that a parent can tell another component to
   read again. Invalidate the query instead. A callback chain breaks without
   a sound when a component moves.

## State

There are three places for state. Choose by where the state comes from.

1. Data from the API belongs to TanStack Query (`@tanstack/react-query`).
   Read each `GET` in `app/web/api.ts` with `useQuery` and send each `POST`
   with `useMutation`. Almost all state is this kind, because the app shows
   what is on disk.
2. Never copy data from a query into `useState` or an atom. The copy goes
   stale when the query reads again, and "Reload must always show the truth
   on disk" in the [app skill](../app/SKILL.md) stops holding.
3. Keep the query keys and the query and mutation hooks in
   `app/web/queries.ts`. A key spelled in two files can differ, and then an
   invalidation misses.
4. A route that changes something returns the new state. Put it in the
   cache with `setQueryData`, then invalidate every other query. A change to
   the profile changes the feed and the publish bar too, and a `GET` reads
   only from disk, so reading again is cheap and a missed invalidation is
   not.
5. Take "working" and the error from the query or the mutation. Do not keep
   flags of your own for them. Give each change its words in
   `app/web/queries.ts`. `Operations`, at the foot of the left column, shows
   them while it runs and says how it came out, so a dialog can close as
   soon as the user has answered. Keep one open only when they may have to
   correct what they typed, as in "Add connection".
6. Use `useState` for state that belongs to one component and can be lost
   when it goes away: the text in a box, whether a panel is open, "Copied".
7. Use Jotai for state that does not come from the API and that components
   far apart share. Add Jotai when the first such state appears, not
   before. With none, an atom would only hold what a query or `useState`
   should.
8. Keep the open page in the address, after the `#`, with `usePage` and
   `PAGES` in `app/web/usePage.ts`. A page is then a plain link, and the
   back button and reload work. Hide the feed's page and do not take it out
   when another opens, or a post being written is lost.
9. Do not fetch in `useEffect`. Use it for things outside React, such as
   the object URL of a chosen image in `app/web/Images.tsx`.

## Words and looks

1. Take every colour, and anything else a theme could change, from a custom
   property on `:root` in `app/web/style.css`. Do not write a colour in a
   rule or in a `style` attribute. A theme is another set of values for
   those properties, so a colour written anywhere else stays behind when
   the theme changes. The app has one look, dark, in the colours of
   Catppuccin Mocha, with the same values as `site/style.css`. Change both
   together.
2. Write text that the user reads so that it can be translated: whole
   sentences in one piece, never built by joining parts, and with the
   number passed in, never tested by hand for "s". Word order and plurals
   differ between languages.
3. Format dates and numbers with `Intl` or `toLocaleString`, as `when` in
   `app/web/common.tsx` does.
4. Never translate or restyle what someone else wrote: a post, a handle, an
   alias. It is theirs, and it is signed.

## Accessibility and hooks for automation

1. Use the element that means what the thing is: `button` for an action,
   `a` for a link, a heading for a heading, `ul` for a list. A screen
   reader and a keyboard get their behaviour from the element.
2. Give every input a `label`. A `placeholder` is a hint, and it is gone
   once the user types.
3. Give a button that shows only a symbol, such as an emoji, an
   `aria-label` that says what it does.
4. Show an error with `ErrorText` from `app/web/common.tsx`, which has
   `role="alert"`, and a notice in an element with `role="status"`, so that
   it is read out when it appears.
5. Everything works with the keyboard alone, and the focus goes somewhere
   sensible when a panel opens or closes.
6. A test or a script finds an element the way a person does: by its role
   and name, or by its label. An element found that way is also one a
   screen reader can find, so the test checks both.
7. Add `data-testid` only where role and name cannot tell elements apart
   or will not stay the same, such as one thread in the feed, one
   connection's row, or the publish bar's summary. Name it for what the
   thing is, in lowercase with hyphens: `thread`, `connection-row`. Do not
   put one on every element. Each is a promise to keep.
8. Do not find an element by a CSS class. A class is for looks and changes
   with them.

## Tests and tools

1. Test every hook and every plain function in `app/web/`: each thing it
   returns, each error, and what it does while a request runs. A test file
   sits beside the code as `<name>.test.ts`.
2. Test a component for what its markup decides: what shows in each state,
   and that roles, labels and test ids are there. Leave the logic to the
   hook's tests.
3. A test never reaches the real server. Stand in for `app/web/api.ts`.
4. Code passes the linter and is formatted by the formatter before it is
   done. Do not turn a lint rule off in a line without a comment that says
   why.

## Not built yet

1. There is no linter and no formatter:
   [lint-and-format](../../../plans/ready/lint-and-format.md).
2. Only `Markdown.ts`, `involves.ts`, `lastError.ts`, `fetches.ts` and
   `operations.ts` have tests, in `test/`. Nothing can run a test of a
   `.tsx` file or of a hook:
   [front-end-tests](../../../plans/ready/front-end-tests.md).
3. Most logic is inside components:
   [component-hooks](../../../plans/todo/component-hooks.md).
4. There is no way to choose another look: [themes](../../../plans/todo/themes.md).
5. All text is English, written in the markup:
   [localization](../../../plans/todo/localization.md).
6. The boxes for an edit, a reply and an image's description have no
   label, and the button that adds a reaction has no `aria-label`:
   [accessibility](../../../plans/todo/accessibility.md).
