# Component hooks

Move the logic out of the components in `app/web/` into hooks, as
"Components" in the [front-end skill](../../.claude/skills/front-end/SKILL.md)
says, so that a component is mostly markup and the logic can be tested
alone. [front-end-state](../done/front-end-state.md) moved the largest part.

The logic that is left is in `Compose`, `Own` and `Respond` in
`Feed.tsx`, `AddConnection` in `Connections.tsx`, and the chosen image in
`Images.tsx`.

## Open questions

1. Which files to split. `Feed.tsx` has ten components in it.
