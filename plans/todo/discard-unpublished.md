# Discard unpublished changes

Let the user revert everything they have not published, in one step, so that
their content is again what they last published. Today each change has to be
undone by hand.

## Open questions

1. Does it cover changes that are committed and not pushed? A publish whose
   push failed leaves a commit, and to the user that is not published either.
   But a push can reach the host and still report a failure, so does it have
   to ask the host first?
2. What happens when nothing was ever published? There is nothing to go back
   to, and reverting would delete the profile too. The key file must stay
   whatever happens.
3. Text and images that were never published exist nowhere else. Is a list of
   what will be lost and a question enough, or is a copy kept for a while so
   that it can be undone?
4. Can the user also discard one change and keep the rest?
5. Connections are lines in the profile, so reverting it brings back those
   removed since the last publish and drops those added. What happens to
   their copies in `connections/`?
6. What is the verb called, and is the button in the publish dialog, beside
   the list of changes?
