# Flat files on a CDN

After: index-json

Let a user publish their content as plain files on a CDN or any other static
host, such as Cloudflare R2, S3 or a folder on a web server, and let others
fetch it from there over HTTPS. A user then needs no account on a git host,
and a reader needs only to fetch files.

This is about the place the data is fetched from: what a connection's
`location` points at. It is not about the view composed for reading, which
is [browser-reader](browser-reader.md). Build [index-json](index-json.md)
first, because a static host cannot list a directory.

## What already fits

1. A content repository is plain files already, and each is signed or named
   by its hash. The host is trusted for nothing, so a reader can take the same
   files from anywhere.
2. `readTree` reads a directory and does not care how it got there.

## Proposed answers

None of these is decided.

1. **The address.** `location` is `files+https://<address>/`, the directory
   that holds `<public key>/`. A git URL over HTTPS looks like any other web
   address, so the prefix is what tells them apart. An old reader shows the
   connection as one it cannot reach. This changes the
   [format](../../docs/format.md).
2. **Files as they are.** The tree is uploaded file by file, not as one
   archive. One new post is then one small download, and a browser can read
   it.
3. **Finding what changed.** The index gives the SHA-256 of every file. A pull
   fetches the index, then only the files whose hash it does not have. A file
   that does not match the index came from a stale cache: keep the old one and
   try at the next pull.
4. **Publishing.** The app uploads through the S3 protocol, which R2, S3,
   Backblaze B2 and many others speak. The secret goes in `.env`. A folder to
   upload by hand serves every other host. The order is images, items and
   profile first, the index next, and deletions last, so that a reader in
   the middle never finds the index naming a file that is not there.
5. **`me/` stays a git repository**, with no remote. It is how the app knows
   what is not published yet, and it is the user's own history and backup. The
   user never sees it, and needs no git host.
6. **A connection's copy** is a plain directory in `connections/`, filled by
   downloads into a temporary one and then put in place.
7. **Git stays.** Each user publishes in one place, and a reader can have
   connections of both kinds.

## What has to be handled

1. **Where a reader's computer is sent.** The address is someone else's. Fetch
   over HTTPS only, refuse addresses on the reader's own computer or network,
   after each redirect too, and limit the size of every file and of the
   whole.
2. **Names in the index.** It is not signed. Use a name only if it is one the
   format allows, so that it can never lead to a file outside the copy.
3. **Caches.** A CDN can serve an old index for a while. Upload it with a
   short cache time, and say when the copy was last fetched, as now.
4. **What a host can hide.** It can leave things out or serve an old copy, and
   a reader cannot tell. A git host can do the same.
5. **Branches go away.** Experiments run on branches of a content repository.
   They stay on git, or use a directory for each experiment.
6. **History goes away for readers.** They see what is there now. Removing a
   post really deletes it from the host, and copies may still remain.
7. **Who reads what.** The owner of the host can see who fetches which file
   and when. On GitHub that is GitHub. On your own it is you.
8. **Cost.** The owner may pay for what others fetch.

## Open questions

1. Are the proposed answers right? The address, and keeping git inside `me/`,
   shape everything else.
2. Which host is tried first?
3. Is the index signed? Then a host could not mix an old index with new files
   unseen, but only the owner could rebuild it. The format says it is not
   signed.
4. Can a user who is on git move here, and keep their readers? That is
   [move-host](move-host.md).
