# An image that git ignores is left out of a publish without a word

Level: medium
Confirmed: no

## Where

`changes` in `src/git.ts`.

## What happens

`git status` leaves out ignored files. If the user's own git settings ignore
`*.png`, the post is published, its image is not, and nothing says so. A
pattern such as `*.txt` would hide posts.

## How to see it

1. Set `core.excludesFile` to a file that holds `*.png`.
2. Post with a PNG image, and publish. The remote has no image.

## What should happen

Everything in the user's tree is published, or the publish refuses and says
why.
