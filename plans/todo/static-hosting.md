# Static hosting

Let a user publish their content as a file or files on any static host, and
let others fetch it from there. Today a content repository is a git
repository hosted on GitHub, so publishing and pulling both need git on the
machine and publishing needs a GitHub account. That is fine for now. Later a
user should need neither.

This is about the place the data is fetched from: what a connection's
`location` points at. It is not about the view composed for reading, which
is [browser-reader](browser-reader.md).

## Open questions

1. What a `location` is when it is not a git URL. The format says it is a
   git URL today.
2. One file, such as an archive of the whole tree, or the tree's files as
   they are? The tree as files needs [index-json](index-json.md), because a
   static host cannot list a directory.
3. How a user publishes without git: what uploads the files, and to where?
4. How a pull finds what changed without fetching everything again.
5. Whether git stays as a second way to publish and pull, and whether one
   user can publish in both places at once.
6. What happens to the local copies in `me/` and `connections/`, which are
   git clones today.
