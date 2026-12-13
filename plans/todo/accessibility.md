# Accessibility and hooks for automation

Bring `app/web/` up to "Accessibility and hooks for automation" in the
[front-end skill](../../.claude/skills/front-end/SKILL.md). What a first
reading found:

1. No label: the title and text of a new post, the text of an edit and of a
   reply, and an image's description. They have a `placeholder` only.
2. Errors and notices are plain paragraphs, so nothing reads them out.
3. The button that adds a reaction is named only by `title`, and a
   reaction's button says only the emoji and a count.
4. Nothing has a `data-testid`. `scripts/walkthrough.ts` finds elements by
   CSS class and by their text.
5. One colour is written in a rule: the `#fff` on `button`.

6. From the [web-platform skill](../../.claude/skills/web-platform/SKILL.md):
   a removal is confirmed in a panel and not a `dialog`, the emoji picker
   is not a `popover`, and images in a post have no size.

## Open questions

1. How far to go: a named standard such as WCAG 2.2 AA, or the rules in the
   skill?
2. How it is checked: by hand with a screen reader, by `axe` in the tests,
   or both?
3. Which browsers: the web-platform skill says Baseline Widely available.
   Where is that written so that a tool can check it?
