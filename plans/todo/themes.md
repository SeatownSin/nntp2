# Themes

After: dark-mode-toggle

Let the app be shown in more than one look. Every colour but one already
comes from a custom property on `:root` in `app/web/style.css`, with a
second set for dark, chosen by the system.

[dark-mode-toggle](../ready/dark-mode-toggle.md) lets the user choose light
or dark, and moves every colour to a `light-dark()` pair. A theme is more
than that: another set of colours altogether. Build the toggle first.

## Open questions

1. Who chooses a theme: the user in the app, the person who installs it, or
   both?
2. Where the choice is kept. It is not content, so it does not belong in
   the content repository.
3. What a theme can change besides colour: the font, the spacing, the
   width?
4. Whether a theme is a CSS file anyone can add, and where those go.
