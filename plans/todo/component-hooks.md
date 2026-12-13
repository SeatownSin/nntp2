# Component hooks

After: front-end-state

Move the logic out of the components in `app/web/` into hooks, as
"Components" in the [front-end skill](../../.claude/skills/front-end/SKILL.md)
says, so that a component is mostly markup and the logic can be tested
alone. Do it after [front-end-state](../ready/front-end-state.md), which
moves the largest part already.

The logic that will be left is in `Compose`, `Mine` and `Reactions` in
`Feed.tsx`, `AddConnection` in `Connections.tsx`, and the chosen image in
`Images.tsx`.

## Open questions

1. Which files to split. `Feed.tsx` is 362 lines with six components in it.
