# Adversarial review of recent pull requests

## Goal

Find what is wrong in the code that was merged quickly on 13 and 14 December
2026, by trying to break it and not by checking that it works. It is done
once. Each fault that is found is shown to be real, and then fixed or written
down.

## Design

### What is reviewed

Pull requests #26 to #41, as they are together on `main` at `58016e6`. A fault
that a later one already fixed does not count. In order of what a fault would
cost:

| Part | Pull requests | What to try to break |
|------|---------------|----------------------|
| Signed content | #26 exact-bytes, #36 format-upgrades-build, #39 split-store-build | A signature that stops verifying, a post lost or changed, an upgrade or a publish that stops halfway |
| Other people's input | #32 easier-connections, #33 warn-other-profiles, #35 copy-commands | An address, a profile or a repository made to do harm: to run a command, write outside its directory, pass as someone else, or stop the rest of the feed |
| Setup and settings | #29 first-setup, #40 settings-through-config | A key file that is overwritten or published, setup run twice or over what is there, a setting that points at the wrong user |
| The app | #41 themes-and-accessibility-build | Text that is lost, an action that runs twice, a failure that is not shown |
| The tests | #27 front-end-tests, #28 test-names, #38 steady-json-test | A test that still passes when the code it names is broken |

#30, #31, #34 and #37 changed only plans, and are not reviewed.

### How

1. Each part has its own reviewer, in a fresh session that did not write the
   code. It gets the part's row, the diffs, the plans in `done/` and the
   skills. It is told that there are faults and to find them.
2. A plan's "Result" is a claim to test. So is a comment, and so is a test's
   name.
3. A finding names the file and line, what someone does, and what goes wrong.
   Without those three it is dropped. Style and taste are not findings.
4. Someone other than the reviewer who found it then tries to prove each
   finding wrong. What survives is shown with a failing test, or with steps
   where a test cannot reach.
5. Work in a worktree, as a simulated user, with repositories on the same
   disk. Never use the real `me/` or key file, and publish nothing to GitHub.

### What happens to a finding

1. **High:** loses or changes content, exposes a key, accepts a forgery, or
   runs someone else's code. Fix it first, on a branch of its own.
2. **Medium:** something a user does fails or misleads. Fix it, with others
   in the same part on one branch.
3. **Low:** everything else. Fix it if it takes a few lines. If not, add a
   stub to `todo/`.

This repository is public. Tell the user about a high finding directly, and
put it in no plan, commit or pull request until its fix is ready.

## Steps

1. Review the five parts. They do not depend on each other.
2. Try to prove each finding wrong, and drop those that fall.
3. Give the user the list that is left, with the worst first, and agree on
   what to fix.
4. Write the failing tests, then the fixes.
5. Add the stubs, and write the result here.

## Tests

1. Each fix has a test that fails without it.
2. For the tests part, break the code on purpose in at least three places in
   each of `src/own/`, `src/connections.ts` and `app/web/`, one at a time, and
   see that a test fails. Where none does, add one. Undo each break.

## Docs and skills

Change the skill that should have prevented a fault, if the same fault could
be made again. Change the README or the format only where a finding shows that
they are wrong.

## Done when

All five parts are reviewed, no high or medium finding is open, each low one
is fixed or has a stub, and `npm run check` passes. "Result" says how many
findings there were in each part, how many fell in step 2, and which parts
had none.
