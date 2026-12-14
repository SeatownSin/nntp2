# An image used only by a post in a newer format is called unused

Level: medium
Confirmed: no

## Where

`removingFiles` in `src/own/items.ts`; `publishState` in `src/own/publish.ts`.

## What happens

The names of used images come from items this nntp2 can read. When a newer
nntp2 on another computer wrote version 2 of a post, removing version 1 here
deletes the image that version 2 needs. A publish also tells the user to
delete it. By reading, the same holds for an item that fails verification.

## How to see it

1. Have version 1 in this format, and version 2 of the same post in a newer
   one, with one image in both.
2. Remove version 1. The image is gone.

## What should happen

While the tree holds an item that cannot be read, no image is deleted or
called unused.
