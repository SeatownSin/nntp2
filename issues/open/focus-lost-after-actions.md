# The keyboard focus is lost after common actions

Level: medium
Confirmed: no

## Where

`app/web/Respond.tsx`, `Publish.tsx`, `Compose.tsx`.

## What happens

The button that was pressed becomes disabled or goes away, and the focus falls
to the page. This happens with "Post", with "Fetch" and when a reaction is
taken back. It breaks rule 5 under "What everyone needs" in the accessibility
skill.

## How to see it

1. Press "Fetch" with the keyboard, and read `document.activeElement`.

## What should happen

The focus stays on the button, or goes to what took its place.
