# When GitHub refuses a lookup

Looking someone up by their GitHub account name asks GitHub's API, which
answers 60 questions an hour from someone who is not signed in. When it
refuses, nntp2 asks again as the user, with the sign-in their computer already
has. If that cannot work either, it says how long to wait.

## Decided

1. The first try has no sign-in, as now. A sign-in is used only after GitHub
   refuses because of its limit, so most lookups never need one.
2. Then nntp2 tries to sign in and asks the same question again by itself. The
   user presses nothing. GitHub gives someone signed in a limit of their own,
   which is much higher, so there is no wait.
3. If there is no sign-in, or GitHub refuses that one too, it stops and says
   how long until the limit ends, such as "Try again in 12 minutes", and that
   the address of the repository works at once. It does not count down or keep
   trying.
4. This is for the lookup by account name and nothing else. Content
   repositories are still read with no sign-in, as "Reading and publishing" in
   the [README](../../README.md#reading-and-publishing) says. So whatever a
   lookup finds is still read anonymously before it is offered, and a private
   repository cannot look like one that everyone can read.
5. Any other error from GitHub shows as it does now, with no second try.

## Open questions

1. Which sign-in: the one `gh` has, `NNTP2_GITHUB_TOKEN`, or either?
2. When the computer has no sign-in, does the app offer to start one, or only
   say how, with `gh auth login`?
3. GitHub then knows which account looked up whom. Does the app say so?
