# Accessibility and hooks for automation

Bring `app/web/` up to "Accessibility and hooks for automation" in the
[front-end skill](../../.claude/skills/front-end/SKILL.md). What a first
reading found:

1. No label: the text of an edit and of a reply, and an image's
   description. They have a `placeholder` only.
2. The button that adds a reaction is named only by `title`, and a
   reaction's button says only the emoji and a count.
3. A thread has no `data-testid`. `scripts/walkthrough.ts` finds most
   elements in the feed by CSS class.
4. From the [web-platform skill](../../.claude/skills/web-platform/SKILL.md):
   removing a post or a reply is confirmed in a panel and not a `dialog`, the emoji picker
   is not a `popover`, and images in a post have no size.

`npm run lint` finds none of these. The recommended rules of
`eslint-plugin-jsx-a11y` leave out `control-has-associated-label`, which looks
for an input or a button with no name.

## Open questions

1. How far to go: a named standard such as WCAG 2.2 AA, or the rules in the
   skill?
2. How it is checked: by hand with a screen reader, by `axe` in the tests,
   or both?
3. Which browsers: the web-platform skill says Baseline Widely available.
   Where is that written so that a tool can check it?
