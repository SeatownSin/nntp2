# Text that was typed is lost

Level: medium
Confirmed: no

## Where

`app/web/Feed.tsx`, `useRespond.ts`, `useOwn.ts`, `useCompose.ts`,
`useMakeSmaller.ts`.

## What happens

There are three ways. Choosing a person under "Connections" takes threads
without them off the page, with any open reply or edit. What is typed while a
post, a reply or an edit is being saved is wiped when the save ends. An
image's description that is typed while "Make it smaller" runs is replaced by
the old one.

## How to see it

1. Open a reply and type. Choose a person who is not in that thread, then
   "Show all", then "Reply". The box is empty.
2. Post with four large images, and go on typing. The text is gone when the
   save ends.
3. Press "Make it smaller" and type a description before it ends.

## What should happen

Text stays until the user sends it or removes it.
