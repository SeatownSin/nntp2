# Check every pull request on GitHub

## Goal

Every pull request and every push to `main` runs `npm run check` on macOS
and Linux, on GitHub's own computers, and shows the result on the pull
request. A reviewer sees that the tests pass without asking how they were
run, and a test that passes only because of a setting on the author's
computer fails there.

## Design

A workflow, `.github/workflows/check.yml`, runs on `pull_request`, on a push
to `main`, and by hand with "Run workflow". It installs the tools with
`jdx/mise-action`, so the versions come from `mise.toml`, then runs `npm ci`
and `npm run check`. Each system is a job of its own, and one that fails
does not stop the others. The tests never use the network, so it needs no
secret, and it can only read the repository.

GitHub's runners have nothing set up beyond their tools. There git's default
branch is `master`, so a test that makes a bare repository names its branch.

It is free on a public repository. A macOS runner can wait in a queue for a
while when GitHub has few free; that is GitHub's capacity, not a failure of
the change, and "Re-run jobs" tries again.

Windows joins the list once nntp2 runs on Windows: see windows.

## Steps

1. `.github/workflows/check.yml` with `ubuntu-latest` and `macos-latest`.
2. `bare()` in `test/cli.test.ts` makes its repository with `-b main`.
3. The README's development section and the branches skill say what the
   workflow does.

## Tests

The workflow is the test: it passes on both systems on the pull request that
adds it. The three `repository init` tests in `test/cli.test.ts` fail on a
runner without step 2.

## Docs and skills

The README's development section, and rule 3 of the branches skill under
"Pull requests".

## Done when

The check passes on both systems on the pull request that adds it.
