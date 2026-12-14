# A publish can send more than the user was shown

Level: high
Confirmed: no

## Where

`app/web/Publish.tsx`, `app/web/queries.ts`; `repository publish` in
`src/cli.ts`; `src/verbs/repository.ts`.

## What happens

The dialog shows a list that was read earlier, and the request says only
`confirm: true`. The server publishes whatever is on the disk. The command has
the same gap while it waits for an answer. This breaks rule 3 under "The front
end" in the app skill. The page also does not read again when you come back
from a terminal beside it, because only `visibilitychange` is listened for.

## How to see it

1. Open the app with one post that is not published.
2. In a terminal, run `nntp2 post create -m "not shown"`.
3. In the page, press "Publish", then "Publish now". The list has one post,
   and two are pushed.

## What should happen

The request says what was shown, such as a hash of the list, and the publish
refuses when that is no longer what is there.
