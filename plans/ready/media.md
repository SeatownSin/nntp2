# Media

## Goal

A user can put images in a post. They are in the author's own content
repository, covered by the author's signature, and shown in the feed without
asking any other site for anything.

Images are JPEG, PNG, GIF and WebP. Video, audio and other files stay links.

## Design

### Files

1. An image is at `<public key>/files/<sha256>.<ext>`, where the name is the
   SHA-256 of its bytes in lowercase hex, and the extension is `jpg`, `png`,
   `gif` or `webp`.
2. An item names each file it uses in a `file` header, 0 or more times:
   `file: <sha256>.<ext>`. The item's signature covers the name, and the name
   is the hash, so the file needs no signature of its own. A file that no
   item names is not content.
3. The body shows it with Markdown: `![a cat](files/<sha256>.jpg)`. A reader
   that does not know about files shows "[image: a cat]".
4. An image is at most 5 MB, and a post has at most 4. GitHub refuses a file
   over 100 MB and asks for repositories under about 1 GB, and every reader
   copies all of it.
5. SVG is not allowed. It can hold scripts.

### Adding

1. "Add image" in the app takes a file and asks for a description, which
   becomes the alt text. `post --image <file>` does the same.
2. `src/image.ts` reads the type from the first bytes, never from the name,
   and removes everything that is not needed to show the image: location,
   camera, time, comments and thumbnails. It keeps the rotation and the color
   profile, and does not compress again. It keeps only the parts it knows, so
   a new kind of metadata is dropped and not missed.
3. This runs in `src/store.ts`, so no way of posting can skip it.
4. An image that is too large is refused. The app offers to make it smaller
   first, in the browser.
5. Images arrive with the post in one request and are written just before the
   item. An image chosen and then dropped is never in `me/`, where it would be
   published. That route alone takes a larger request body.

### Showing

1. `GET /api/files/<public key>/<sha256>.<ext>` serves a file from your tree or
   a connection's. Build the path only from a key and a name that match their
   patterns, and only for yourself or someone in your profile.
2. Check the hash, the size and the first bytes before serving. Anything wrong
   is a 404, and the page shows "[image: a cat]".
3. Send the type that goes with the extension, `nosniff`, and a content
   security policy of `default-src 'none'; sandbox`.
4. `app/web/Markdown.ts` loads an image only when the item names the file in a
   header. An image on another site stays a link.

### Removing

1. Removing an item, or a version, deletes the files that no other version of
   anything names.
2. It says that copies may remain. Git keeps every image ever pushed, so
   removing one does not make the repository smaller.
3. `publish` refuses a file that fails its check or that no item names, and
   warns when everything in the tree comes to more than 500 MB.

### Left out

1. Images in [private posts](private-posts.md). A file in the tree is public,
   so the app does not offer "Add image" for one.
2. Copying a connection's text without their images. Git can do it with a
   partial clone, if copies get too large.

## Steps

1. `src/image.ts`: recognise and clean each type.
2. The `file` header in `src/item.ts`, and `files/` in `readTree`.
3. Writing, removing and publishing in `src/store.ts`.
4. The route, then the front end, then the command.
5. A scenario in the walkthrough.

## Tests

1. A photo with a location has none after cleaning, keeps its rotation, and
   has the same pixels. One test for each type.
2. A cut-off or mislabelled file, and an SVG named `.png`, are refused and
   never crash.
3. A file with a changed byte is not served, and the post still shows.
4. The route refuses `..`, unknown names and the files of strangers.
5. Removing one of two posts that share an image keeps it. Removing both
   deletes it.
6. An image on another site is never loaded.

## Docs and skills

1. Format: `files/`, the `file` header, and open question 7.
2. README: the command, the feed and the limits.
3. The content, commands and app skills, and the walkthrough.

## Done when

`npm run walkthrough` passes with a new scenario, where Phil posts a photo
and Brian sees it after fetching, and `npm run check` passes.
