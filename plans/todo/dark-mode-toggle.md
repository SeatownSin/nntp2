# Dark mode toggle

Add a light look to the app, and a button that switches to it. The app has
one look, dark, in the colours of Catppuccin Mocha, the same as the site.

## Open questions

1. Is a light look wanted at all, now that the app and the site share one
   dark look?
2. Which colours: Catppuccin Latte is the light set that goes with Mocha.
3. Whether the app follows the system before the user has chosen, or is
   dark until they say otherwise.

What follows was planned when the app had light colours and followed the
system. Where the choice is kept still holds. The colours do not, and
neither does the place: [preferences](../ready/preferences.md) gives the app
the settings page that "Where it is" says to move to, with three choices,
system, light and dark, in place of a button with two. The app already has
the `meta`, set to `dark`, and `--on-accent`. The site has the same colours,
in `site/style.css`, and the two change together.

## Goal

A button in the app's header switches the page between light and dark. The
page follows the system until the user presses it, remembers the choice in
that browser, and goes back to following the system when the user switches
back.

## Design

This follows two guides in the [web-platform skill](../../.claude/skills/web-platform/SKILL.md):
`guides/visual-design/dark-mode.md` and
`guides/ui-components/dark-mode-toggle.md`. Read both before building. What
is written here is what they leave to the app, and where the app differs.

### Where it is

The guide says a site rarely needs the control in view all the time, and
to put it in a settings page. The app has no settings page, and the user
asked for a toggle, so it is a small button at the end of the header. If a
settings page is added, move it there and give it three choices: system,
light, dark.

### The colours

1. `app/web/index.html` gets `<meta name="color-scheme" content="light dark">`.
2. `:root` in `app/web/style.css` gets `color-scheme: light dark`, and the
   two rules from the guide that set it to `light` or `dark` when the
   `meta` says so.
3. Each colour becomes one custom property made with `light-dark()`, such
   as `--ink: light-dark(#1d1d1f, #f2f2f5)`. The `prefers-color-scheme`
   block goes. A media query follows the system only, so it would ignore
   the button. `light-dark()` is Baseline Widely available, so it needs no
   fallback.
4. The `#fff` on `button` becomes a property, `--on-accent`, with a value
   for each scheme.

### The choice

1. There are three states: no stored value, which follows the system;
   `light`; and `dark`. The value is in `localStorage` under
   `color-scheme`.
2. The button has two states, as "Two-state toggles" in the guide says.
   Pressing it asks for the opposite of what is shown. If that differs
   from the system, store it. If it is what the system has, remove the
   stored value. A stored value is never removed because the system later
   came to match it.
3. `nextScheme(shown, system)` in `app/web/colorScheme.ts` is that rule as
   a plain function: it gives `light`, `dark` or nothing to store.
   `useColorScheme` in `app/web/useColorScheme.ts` gives the button its
   `toggle`. It reads the system with `matchMedia` when pressed, writes
   `localStorage` and the `meta`, and listens for the `storage` event so
   that another tab follows.
4. An inline script in `index.html`, straight after the `meta`, sets it
   from `localStorage` before anything is drawn, inside `try`. It is the
   only script in the page that is not a module, and it does nothing else.
5. The choice is kept in the browser and nowhere else. It is not content,
   so it is not in the content repository, and it is not something the
   server needs, so there is no verb for it. Simulated users are on
   different ports, so each has their own.

### The button

1. A `button` with both texts in it, "Switch to dark theme" and "Switch to
   light theme", each with its symbol. CSS shows the one that fits, by the
   `meta` and the system together, and hides the other with `display:
   none`, which also hides it from a screen reader. The button is then
   right before any script runs, and when the system changes.
2. The text is hidden from sight with a `.visually-hidden` class and left
   for a screen reader. The symbol has `aria-hidden`.
3. It has `data-testid="color-scheme-toggle"`, because its name changes
   with its state.

## Steps

1. Change `style.css` to `color-scheme` and `light-dark()`, and add the
   `meta`. The page looks as it did, in light and in dark, with the
   system's setting. Check both before going on.
2. Write `colorScheme.ts` and its test.
3. Write `useColorScheme.ts`, the inline script and the button.

## Tests

1. `test/colorscheme.test.ts`, with Node's runner, tests `nextScheme` with
   each pair of shown and system, and walks the guide's example: system
   light, toggle stores `dark`; system turns dark and then light again, and
   the stored value stays; toggle removes it.
2. By hand, with `npm start`: the button switches the page with no reload;
   a reload keeps the choice with no flash of the other scheme; a second
   tab follows; the browser's own controls and scrollbar change with the
   page; with the choice removed, changing the system's setting changes
   the page.
3. When [front-end-tests](../ready/front-end-tests.md) is built, add a test of
   `useColorScheme` with a stand-in for `localStorage` and `matchMedia`.

## Docs and skills

1. "Motion, colour and size" in the web-platform skill says that every
   colour is a `light-dark()` pair, and "Not built yet" loses its line
   about `color-scheme`.
2. Rule 3 under "Where code goes" in the app skill names the colour scheme
   beside whether "Publish" asks, as a choice kept in `localStorage`.

## Done when

The button switches the page and the choice survives a reload, the page
follows the system when no choice is stored, and `npm run check` passes.
