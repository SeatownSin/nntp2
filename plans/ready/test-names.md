# Test names

## Goal

No test names a person Alice or Bob. The tests use `brianKantor` and
`philLapsley`, as rule 7 in `CLAUDE.md` says, so a test reads like the
simulations and the walkthrough. Nothing the tests check changes.

## Design

Two files use the made-up names, as variables and as handles in the data:
`test/feed.test.ts` and `test/signing.test.ts`. The other tests already
use the real ones.

| Now | Becomes |
|-----|---------|
| the variable `alice` | `brian` |
| the variable `bob` | `phil` |
| the handle `"alice"` | `"brianKantor"` |
| the handle `"bob"` | `"philLapsley"` |
| the alias `"Al"` | `"Bri"` |
| `git@github.com:alice/alice-nntp2.git` | `git@github.com:facetcounter/brianKantor-nntp2.git` |
| `https://example.com/alice-nntp2.git` | `https://example.com/brianKantor-nntp2.git` |

1. `me` stays. It is the user the test acts as, and `facetcounter` is
   that user only on one person's machine.
2. `stranger`, `gone` and `mallory` stay. Each names a part in the test,
   not a person: someone not in the profile, someone whose content is
   missing, and someone who tampers.
3. An assertion that names a handle changes with it, such as the list
   `["alice", "me"]` in the reactions test, which becomes
   `["brianKantor", "me"]`. It is sorted, and stays in order.
4. A line that grows past 120 characters is wrapped.

## Steps

1. Rename in `test/feed.test.ts`, with the handles and alias in its data
   and assertions.
2. Rename in `test/signing.test.ts`, with the locations and the pattern
   that matches the connection line.
3. Search `test/`, `src/`, `app/` and `scripts/` for `alice` and `bob` in
   any case, as whole words. Nothing is left.

## Tests

`npm run check` passes with the same number of tests as before, 181, and
none skipped.

## Docs and skills

None change. The rule is in `CLAUDE.md` and the writing-skills skill
already.

## Done when

The search in step 3 finds nothing, and `npm run check` passes.
