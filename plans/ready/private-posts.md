# Private posts

## Goal

A user can write a post that only the people they choose can read: one
person, several, or nobody but themselves. Everyone else sees that they
published something private, when, roughly how large it is and how many can
read it, and not who or what.

## Design

The rules under "Not built yet: encryption" in the
[keys-and-encryption skill](../../.claude/skills/keys-and-encryption/SKILL.md)
apply. The encrypted post is in the author's public content repository, like
any other item.

### Encryption keys

1. Derive an X25519 private key from the user's secret with HKDF-SHA-256, an
   empty salt and the info `nntp2 encrypt 1`.
2. Publish the public half in the profile as `encrypt: 1 <64 hex>`, 0 or 1
   times. The number is the one in the label. The tool adds the header
   whenever it signs a profile.
3. A person with no `encrypt` header cannot be chosen yet. The app shows them
   and says that they have to sign their profile with a newer version.

### A private item

An item with `type: application/x-nntp2-private` and no `title` and no
`ref`. A reader treats one that has either as missing. Its body is bytes, in
this order:

| Part        | Bytes      | What it is |
|-------------|------------|------------|
| `ephemeral` | 32         | An X25519 public key made for this version alone |
| `commit`    | 32         | SHA-256 of `nntp2 private commit 1` and the content key |
| `count`     | 1          | How many slots, 1 to 255 |
| `slots`     | 48 x count | The content key, encrypted once to each reader, in random order |
| `sealed`    | the rest   | The inner post, encrypted with the content key |

1. The content key is 32 random bytes, new for each version.
2. A slot's key is HKDF-SHA-256 of the X25519 shared secret, with the info
   `nntp2 private slot 1`, then the item's `<public key>/<contentid>/<version>`,
   `ephemeral` and the reader's encryption key. The item's key is there so
   that nobody can copy the bytes into an item of their own and pass the
   post off as theirs.
3. Slots and `sealed` use AES-256-GCM with a nonce of zeros. That is safe only
   because every key encrypts exactly one thing. Never encrypt twice with one.
   The additional data of `sealed` is every byte before it.
4. `commit` makes every reader see the same post. Without it, an author could
   make one item that opens to different text for different readers.
5. The author always has a slot. `count` includes it.

The inner post is a 4-byte length, then headers and a body in the layout of a
signed file without `sig`, then zeros up to the next power of two, and at
least 1,024 bytes in all. Its headers are `type`, `title` and `ref`, as for an
item, and `to`, once for each reader's public key, with the author's left
out. The inner `type` cannot be the private type.

### Reading

1. The local server decrypts. The secret and the encryption key never reach
   the browser.
2. Try the user's key on every slot. An item with no slot for them is left
   out of the feed, with no placeholder.
3. An opened post is an ordinary post in the feed, marked private, with the
   names of everyone who can read it.
4. Never write the opened text to disk. `me/` is published, and a cache
   elsewhere would outlive the post.

### Writing

1. "Post" gets a choice: "Public", the default, or "Private". Private lists
   your connections with a box for each. With none ticked, it says "Only you
   can read this."
2. For someone who does not have you as a connection, as their profile shows,
   say that they will not see it until they add you.
3. A reply or reaction to a private post is private, to the same readers. It
   cannot be made public: its `ref` would show which post it answers. Leave
   out, and name, a reader whose encryption key you do not have.
4. An edit keeps the readers. To change them, remove the post and write
   another. Someone who could read a version can keep it.
5. Before a private post is signed, and again in the publish dialog, say:
   "Only the people you chose can open this. It stays encrypted in public for
   good. If one of their keys ever leaks, it can be read. They can also copy
   it."
6. In the list of what is not published, call it "a private post", with no
   title.
7. Commands: `post --to <name>`, repeated, and `post --private` for only
   yourself. `reply` and `react` follow rule 3.

### Publishing

The warning for a private post is not the one for a public post, and someone
who is tired of one has not yet read the other. So the publish dialog asks
about each on its own.

1. The dialog has two sections, "Public" and "Private". Each has its own list
   of what is not published, its own warning, and its own "Don't show this
   again". The public warning stays as it is. The private one is in rule 5
   above.
2. Turning one question off leaves the other on. A user who turned off the
   question for public posts is still asked the first time they publish a
   private one.
3. The dialog opens when something is not published in a section whose
   question is on. It shows that section. For the other, it shows the section
   too if its question is on, and otherwise one line, such as "Also publishes
   2 public changes", so that nothing goes out unmentioned. A section with
   nothing in it does not show.
4. One button publishes everything. A publish is one commit, so the user
   cannot publish one section and hold back the other.
5. What stops a publish and the other warnings go above both sections.
   Commits that are not pushed yet count as public.
6. A `Change` in `src/views.ts` gets `private`, true for a private item. For
   a file that was removed, look at the committed one.
7. `useAskBeforePublishing` takes which question it is about. The public one
   keeps the key it has in `localStorage`, so a choice already made holds.
   Both can be turned back on where "Ask before publishing" is: the
   Preferences page if [preferences](../done/preferences.md) is built, else the
   profile page.
8. `nntp2 repository publish` prints the same two lists, each with its
   warning, and asks once. `--yes` answers for both.

### What it does not do

1. It does not hide that the author wrote something, when, its size to the
   nearest power of two, or how many can read it.
2. It has no forward secrecy. One leaked secret opens every private post its
   owner could ever read.
3. It does not resist a future quantum computer that breaks X25519, and the
   encrypted posts will still be public then.
4. It has no images. [Media](../done/media.md) are public files. When private
   posts get them, each is encrypted with a random key of its own, and that
   key and the file's name go inside the sealed post, as "Decided" in
   [blob-storage](../todo/blob-storage.md) says.

## Steps

1. `src/seal.ts`: derive the key, seal and open, with WebCrypto only.
2. The `encrypt` header in `src/profile.ts`.
3. Open private items in `readTrees`, and carry the readers to
   `src/views.ts`.
4. Writing, replying, reacting and editing in `src/own/items.ts` and the API.
5. The commands, then the app.
6. The publish dialog, with `private` in `Change` and the second question.
7. Two more scenarios in the walkthrough: a post for one person, and one for
   two people where the third sees nothing.
8. Ask someone who knows cryptography, and who did not write it, to review
   `src/seal.ts` and this design before anyone relies on it.

## Tests

1. Each reader and the author open a post. Nobody else does.
2. A change to any byte, or a copy signed by someone else or under another
   id or version, does not open.
3. Slots that hold different content keys do not open.
4. Fixed keys and a fixed post give fixed bytes, kept in the test, so a later
   change cannot make old posts unreadable.
5. The public file holds no title, reader's key, `ref` or text of the post.
6. A reply and a reaction to a private post are private to the same readers.
7. A private item that cannot be opened never stops the rest of the feed.
8. No file under `me/` or the connections directory ever holds the opened
   text.
9. `PublishState` marks a new, an edited and a removed private item as
   private, and nothing else, and gives no title or reader.
10. In the walkthrough, someone who turned off the question for public posts
    is asked when they publish a private one.

## Docs and skills

1. Format: the `encrypt` header, private items, and open question 2.
2. README: the commands, the feed, and what private does not hide.
3. keys-and-encryption skill: move what is built out of "Not built yet".
4. The content, commands and app skills, and the walkthrough. Rule 3 under
   "The front end" in the app skill says that there are two questions.

## Done when

`npm run walkthrough` passes with the new scenarios: Phil writes to Brian,
Brian reads and replies, and facetcounter-test, connected to both, sees
neither. `npm run check` passes.
