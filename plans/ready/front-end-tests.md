# Front end tests

After: front-end-state

## Goal

A hook or a component in `app/web/` can have a test beside it, and `npm
test` runs it. The hooks and components that exist are tested as the
[front-end skill](../../.claude/skills/front-end/SKILL.md) says.

Build [front-end-state](front-end-state.md) first. The hooks it writes are
the first things worth testing, and tests of the code it replaces would be
thrown away.

## Design

1. Vitest runs the tests in `app/web/`, with `jsdom` and
   `@testing-library/react`. Node's own test runner cannot load a `.tsx`
   file, and Vitest reads them through the Vite the app already uses. The
   tests in `test/` stay on `node --test`: they test Node code and need no
   page.
2. `npm test` runs both: `node --test` and then `vitest run`. The settings
   are a `test` block in a `vitest.config.ts` at the root that includes
   only `app/web/**/*.test.{ts,tsx}`.
3. A test stands in for `app/web/api.ts` with `vi.mock`, and gives each
   test its own `QueryClient` through a helper in `app/web/testing.tsx`, so
   no test sees another's cache.
4. A test finds elements with Testing Library's `getByRole` and
   `getByLabelText`, and `getByTestId` only where the skill allows a
   `data-testid`.
5. `test/markdown.test.ts` stays where it is. It tests a `.ts` file with no
   page, and it runs in the faster runner.

## Steps

1. Add `vitest`, `jsdom`, `@testing-library/react` and
   `@testing-library/user-event` as development dependencies. Write
   `vitest.config.ts` and `app/web/testing.tsx`. Change the `test` script.
   Leave the test files out of `app/web/tsconfig.json`'s build if they
   need types the app must not have.
2. Test `app/web/queries.ts`: each query hook returns what the API gave,
   each mutation puts its result in the cache and makes the other queries
   read again, and a refused request leaves the cache as it was and gives
   the error.
3. Test the plain functions that have no test: `parent` and `base` in
   `App.tsx`, `summary` in `Publish.tsx`, `when` and `PublicKey` in
   `common.tsx`, and the checks on a chosen image in `Images.tsx`.
4. Test each screen for what its markup decides: `App` shows the first
   setup step that is not done for each `stage`; `PublishBar` shows
   problems and disables "Publish" when there are any; `ConnectionsList`
   shows a warning beside its connection and strays by name only; `Feed`
   shows a placeholder for a missing post with its replies under it.
5. Add a test with each hook that [component-hooks](../todo/component-hooks.md)
   makes, as part of that work.

## Tests

The tests are the work. Each rule under "The front end" in the
[app skill](../../.claude/skills/app/SKILL.md) that a test in a page can
show has one.

## Docs and skills

1. The front-end skill's "Not built yet" loses its line about tests, and
   its "Tests and tools" names `app/web/testing.tsx`.
2. "Tests" in the app skill says where front end tests are.

## Done when

`npm test` runs both runners, every hook and plain function in `app/web/`
has a test, and `npm run check` passes.
