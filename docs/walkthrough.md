# Feature walkthrough

What people can do with nntp2, as scenarios between three people:
facetcounter-test, brianKantor (Brian) and philLapsley (Phil). Each step says
who acts, what they press in the app, and what each person should see. Do the
scenarios in order: each one starts where the last ended.

The [README](../README.md) explains the ideas and the exact rules.

## What people can do

| Scenario | Who acts | Who sees it |
|----------|----------|-------------|
| [1. Publish a profile](#1-everyone-publishes-their-profile) | All three | Anyone |
| [2. Post, and follow someone](#2-phil-posts-and-brian-follows-phil) | Phil, Brian | Brian |
| [3. Reply and react](#3-brian-responds-and-phil-sees-it) | Brian, Phil | Phil |
| [4. Join a conversation](#4-facetcounter-test-finds-the-conversation) | facetcounter-test | facetcounter-test |
| [5. Be seen by some and not others](#5-facetcounter-test-joins-in) | facetcounter-test, Brian | Brian, not Phil |
| [6. Edit a post](#6-phil-edits-the-post) | Phil | Brian, facetcounter-test |
| [7. Take back a reaction](#7-brian-takes-back-a-reaction) | Brian | Phil |
| [8. Change a profile](#8-brian-changes-their-profile) | Brian | facetcounter-test |
| [9. Remove a post](#9-phil-removes-the-post) | Phil | Brian, facetcounter-test |
| [10. Stop following someone](#10-brian-disconnects-from-facetcounter-test) | Brian | Brian |
| [11. Post a photo](#11-phil-posts-a-photo) | Phil | Brian |
| [12. Post several pictures](#12-phil-posts-pictures-with-no-text) | Phil | Brian |
| [13. Take a picture out of a post](#13-phil-takes-a-picture-out-of-the-post) | Phil | Brian |
| [14. Remove a post with pictures](#14-phil-removes-the-post-with-the-picture) | Phil | Brian |
| [15. Mention a picture on another site](#15-phil-mentions-a-picture-on-another-site) | Phil | Brian |
| [16. Edit and remove a reply](#16-brian-edits-a-reply-then-removes-it) | Brian | Phil |
| [17. Be stopped from adding the wrong person](#17-brian-adds-facetcounter-test-again-and-makes-mistakes) | Brian | Brian |
| [18. Read one person at a time](#18-facetcounter-test-reads-one-person-at-a-time) | facetcounter-test | facetcounter-test |
| [19. Fetch and publish at once](#19-facetcounter-test-fetches-and-publishes-at-once) | Phil, facetcounter-test | facetcounter-test |
| [20. Move content to a newer format](#20-phil-moves-to-a-newer-format) | Phil, then everyone | All three |

Two actions come up in every scenario:

1. **Publish** makes what you did visible to others. In the bar above the
   feed, press "Publish", read the list of what is not published and the
   warning, then press "Publish now". The box at the foot of the left
   column says "Publishing…" and then "Published.", and you can go on in the
   meantime. The bar then says "Everything is published". Pressing those words, or "1 change not published", shows the
   same list at any time.
   "Don't show this again" makes "Publish" publish at once from then on.
   Leave it alone here: the steps below say what each question shows.
2. **Fetch** gets what others published. In the same bar, press "Fetch". The
   app does not fetch by itself. The box says when it is done, and whom it
   could not reach.

Publishing is permanent. You can edit or remove your own copy later, but not
the copies other people already fetched.

## Before you start

1. Run `npm run sim -- --branch try-1`, with any name for the branch.
   It opens one page for each person. Keep them side by side:

   | Person            | Page                  |
   |-------------------|-----------------------|
   | facetcounter-test | http://localhost:4000 |
   | brianKantor       | http://localhost:4001 |
   | philLapsley       | http://localhost:4003 |

   The ports follow the order of the folders in `nntp2-sim/`. The lines the
   script prints say which port each person has.
2. Check that each page shows that person's handle. If a page shows a setup
   step instead, stop the app and do scenario 1 for that person first.

The scenarios publish to a branch of each person's real repository on GitHub.
When you are done, stop the app and run `npm run experiment -- reset try-1`
to delete the branch. See "Experiments on a branch" in the
[README](../README.md#experiments-on-a-branch).

`npm run walkthrough` runs scenarios 2 to 20 in Chrome by itself. It checks
that scenario 1 is done, and does not do it.

## 1. Everyone publishes their profile

An experiment starts from what everyone has published, so do this once, before
the first one, with `npm run sim` and no branch. If it is done,
go on to scenario 2.

The app opens on the profile page, and stays there until these steps are done.

1. Each person types a handle and presses "Make my repository". The app makes
   a public repository on GitHub, named `<handle>-nntp2`, or uses the one that
   is there. Someone who made their own opens "Use a repository you made
   yourself", pastes its git URL into "Git URL", and presses "Clone".
2. Each person presses "Create a new identity". Someone who has a key from
   another computer copies the key file into place instead, as the page says,
   and presses "Check again".
3. The handle is filled in. Each person changes it or leaves it, types, if they like, something "About you", and
   presses "Sign and save". The page now shows their profile.
4. **Phil**, **Brian** and **facetcounter-test** each press "2 changes not
   published" at the top of the page. It lists two new files: their profile, and a `.gitignore` that the app
   made to keep their private key out of git.
5. **Phil**, **Brian** and **facetcounter-test** each publish, then press
   "Back to the feed".

**Each sees** "Everything is published", "No posts yet", and "No connections
in your profile yet".

The key file, `me/identity.key`, is the identity. Nobody can recover a lost
one, so each person keeps a copy somewhere safe.

## 2. Phil posts, and Brian follows Phil

1. **Phil** types a title and some text in the box above "Feed" and presses
   "Post". Markdown works: `**bold**` shows as bold. The post appears in
   Phil's feed, and the top of the page says there is a change not published.
2. **Phil** publishes.
3. **Phil** presses their own name at the top of the page, which opens their
   profile, then "Copy my connection info", and gives Brian the line it
   copied. It starts with `connection:` and holds Phil's public key,
   location and handle.
4. **Brian** presses "Add" under "Connections" and pastes the line into
   "Connection". The
   "Location", "Display name" and "Their public key" boxes fill in. Changing a
   box changes the line too. Brian could also type Phil's GitHub username, or
   paste the address of Phil's repository, in the first box, and press "Find".
5. **Brian** presses "Add connection", checks that the public key shown is
   the one Phil gave, and presses "OK".

**Brian sees** philLapsley under "Connections" and the post in the feed.
**Phil sees** nothing new: following is one way, and Phil is not told.

## 3. Brian responds, and Phil sees it

1. **Brian** presses "Reply" under Phil's post, types a reply, and presses
   "Reply".
2. **Brian** presses "+" under the post and chooses 👍.
3. **Brian** publishes.
4. **Phil** presses "Fetch". The reply is not there, because Phil has no
   connection to Brian.
5. **Brian** gives Phil the line from "Copy my connection info".
6. **Phil** adds Brian, then publishes.

**Phil sees** Brian's reply under the post, and 👍 1.

## 4. facetcounter-test finds the conversation

1. **Brian** gives facetcounter-test the line from "Copy my connection info".
2. **facetcounter-test** presses "Add", pastes it into "Connection", types
   "brian" into "Display name", and sees `alias=brian` appear in the line. Then
   facetcounter-test presses "Add connection".
3. **facetcounter-test** looks at the feed. Brian's reply is there, but above
   it is "Something by … that is not here", with the start of Phil's public
   key. facetcounter-test has no connection to Phil, so has no post and no
   name.
4. **Phil** gives facetcounter-test the line from "Copy my connection info".
5. **facetcounter-test** adds Phil, with "phil" as the alias, then publishes.

**facetcounter-test sees** Phil's post in place of the placeholder, with
Brian's reply under it and 👍 1. The names are "phil" and "brian", the aliases
facetcounter-test chose.

## 5. facetcounter-test joins in

1. **facetcounter-test** presses "Reply" under Brian's reply, types an answer,
   and presses "Reply".
2. **facetcounter-test** presses the 👍 on Phil's post. It now says 👍 2, and is
   marked as including theirs.
3. **facetcounter-test** publishes, then gives Brian the line from "Copy my
   connection info".
4. **Brian** adds facetcounter-test and publishes.
5. **Phil** presses "Fetch".

**Brian sees** facetcounter-test's answer indented under their reply, and 👍 2.
**Phil sees** neither the answer nor the second 👍, and still has 👍 1. Phil
follows Brian but not facetcounter-test, and you see only what the people you
follow write.

## 6. Phil edits the post

1. **Phil** presses "Edit" under the post, changes the text, and presses
   "Save".
2. **Phil** publishes.
3. **Brian** and **facetcounter-test** press "Fetch".

**Brian and facetcounter-test see** the new text, marked "edited". Brian's
reply says "to an earlier version", because it was written before the edit.
Neither has "Edit" under the post: only its author can change it.

## 7. Brian takes back a reaction

1. **Brian** presses their marked 👍 on Phil's post. The count drops to 1,
   and a message says copies may remain.
2. **Brian** publishes.
3. **Phil** presses "Fetch".

**Phil sees** no 👍 at all. **Brian** still sees 👍 1, which is
facetcounter-test's.

## 8. Brian changes their profile

1. **Brian** presses their own name at the top of the page, which
   opens their profile, then presses "Edit", changes "About you", and
   presses "Sign and save".
2. **Brian** publishes.
3. **facetcounter-test** presses "Fetch", then "⋯" beside brian in
   "Connections".

**facetcounter-test sees** "Calls themselves brianKantor" and the new text.

## 9. Phil removes the post

1. **Phil** presses "Remove" under the post, reads the question, and presses
   "Remove" again.
2. **Phil** publishes.
3. **Brian** and **facetcounter-test** press "Fetch".

**All three see** a placeholder where the post was, with Brian's reply still
under it. **Brian and facetcounter-test** also still see facetcounter-test's
answer. Removing a post removes only what its author wrote.

## 10. Brian disconnects from facetcounter-test

1. **Brian** presses "⋯" beside facetcounter-test in "Connections", then
   "Disconnect", then "Disconnect" again to confirm.
2. **Brian** publishes, which takes the connection out of their public
   profile.
3. **facetcounter-test** presses "Fetch".

**Brian sees** facetcounter-test gone from "Connections", and the answer gone
from the feed. **facetcounter-test sees** the same feed as before: they still
follow Brian, and are not told.

## 11. Phil posts a photo

1. **Phil** types some text in the box above "Feed", presses "Add image" and
   chooses a photo from a phone or a camera. It appears under the text, with
   a box for a description.
2. **Phil** describes the photo and presses "Post". The list at the top
   of the page has two new files: the post and an image.
3. **Phil** publishes.
4. **Brian** presses "Fetch".

**Brian sees** the photo under the text, the right way up. The copy Brian has
does not say where or when it was taken, or with what camera.

## 12. Phil posts pictures with no text

1. **Phil** presses "Add image" and chooses a file that is named like a
   picture and is not one. The app says "That is not a JPEG, PNG, GIF or WebP
   image", and "Post" cannot be pressed. Phil presses "Remove image".
2. **Phil** adds a picture over 5 MB. The app says how large it is, and "Post"
   cannot be pressed. Phil presses "Make it smaller", and it can.
3. **Phil** adds two more, then changes their mind about the last one and
   presses "Remove image" beside it.
4. **Phil** describes the two that are left, leaves the text empty, and
   presses "Post". The list at the top has the post and two images. The picture Phil
   dropped is not there: it was never saved.
5. **Phil** publishes, and **Brian** presses "Fetch".

**Brian sees** both pictures, in the order Phil added them. A post can have up
to four. "Add image" goes away after the fourth.

## 13. Phil takes a picture out of the post

1. **Phil** presses "Edit" under the post. Each picture is a line in the text,
   such as `![a small square](files/….png)`.
2. **Phil** deletes the second line and presses "Save".
3. **Phil** publishes, and **Brian** presses "Fetch".

**Brian sees** one picture, and "edited". The other picture's file is still in
Phil's repository, because the first version of the post uses it. An edit
cannot add a picture.

## 14. Phil removes the post with the picture

1. **Phil** presses "Remove" under the post, then "Remove" again. The
   list at the top has both versions and both images as removed.
2. **Phil** publishes, and **Brian** presses "Fetch".

**Brian sees** nothing where the post was. There is no placeholder, because
nobody had responded. An image that another post of Phil's still used would
have stayed. Copies may remain, and Phil's git history keeps every image ever
published, so the repository does not get smaller.

## 15. Phil mentions a picture on another site

1. **Phil** posts the text `![a cat](https://example.com/cat.png)`.
2. **Phil** publishes, and **Brian** presses "Fetch".

**Phil and Brian see** a link that says "[image: a cat]", and no picture.
Loading it would tell the other site who is reading.

## 16. Brian edits a reply, then removes it

1. **Brian** replies to Phil's photo from scenario 11, then presses "Edit"
   under the reply. There is a box for the text and none for a title. Brian
   changes the text and presses "Save".
2. **Brian** publishes, and **Phil** presses "Fetch". Phil sees the new
   text, marked "edited".
3. **Brian** presses "Remove" under the reply, then "Remove" again.
4. **Brian** publishes, and **Phil** presses "Fetch".

**Phil sees** the photo with no reply under it.

## 17. Brian adds facetcounter-test again, and makes mistakes

1. **Brian** presses "Add", pastes the line from facetcounter-test, and
   changes "Their public key" to Phil's. "Add connection" refuses: the profile
   there is for a different public key. This is what Brian would see if the
   location were someone else's.
2. **Brian** puts the right key back, and types "philLapsley" into "Display name".
   "Add connection" refuses: another connection is already called
   philLapsley.
3. **Brian** empties "Display name", presses "Add connection", then publishes.

**Brian sees** facetcounter-test under "Connections", and their answer back in
the feed. Neither mistake changed Brian's profile.

## 18. facetcounter-test reads one person at a time

1. **facetcounter-test** presses "Fetch", then posts something of their own.
   It is first in the feed.
2. **facetcounter-test** presses "+" under Phil's photo and chooses 🎉. The
   photo moves to the top: the thread with the latest activity is first.
3. **facetcounter-test** presses "brian" in "Connections". Only the thread
   Brian replied in is left, whole, with everyone's part in it.
4. **facetcounter-test** presses "phil" too. The threads that either Brian or
   Phil has a part in show.
5. **facetcounter-test** presses "brian" again, which leaves Phil's, then
   "phil" again.

**facetcounter-test sees** every thread again. Choosing someone changes only
what facetcounter-test's page shows. Nothing is saved, and reloading the page
shows everything.

## 19. facetcounter-test fetches and publishes at once

1. **Phil** posts something and publishes.
2. **facetcounter-test**, whose post and reaction from scenario 18 are not
   published yet, presses "Fetch and publish", reads the list and the
   warning, and presses "Fetch and publish now".

**facetcounter-test sees** Phil's new post and "Everything is published". The
time after "Last fetched" is now.

## 20. Phil moves to a newer format

Now and then a new version of nntp2 changes the format of the files. This
shows what happens to people who update and to people who have not yet. The
format has not changed so far, so the new version here is a trial: in it,
every text ends with a star, ★.

1. Stop the app. Start it again with the new version for Phil alone, with the
   same branch as before:
   `npm run sim -- --branch try-1 --newer philLapsley`.
2. **Phil** looks at the feed. Everyone's posts are there, and each ends with
   ★. The bar still says "Everything is published": older posts are only shown
   in the new way, and no file has changed. Brian's and facetcounter-test's
   pages are as they were.
3. **Phil** opens their profile. "Your content can move to the newest format"
   says what changed and how many files are older. Phil presses "Upgrade".
   The offer goes, and the list at the top has Phil's profile, posts and
   replies as changed.
4. **Phil** publishes.
5. **Brian** and **facetcounter-test** press "Fetch".

**Phil sees** the same posts as before, and none that was not edited says
"edited".

**Brian and facetcounter-test see**, beside Phil in "Connections", "They
publish with a newer version of nntp2. Update nntp2 to read everything they
publish." Phil's posts are gone from their feeds. What they wrote under one is
still there, under a placeholder.

6. Now everyone updates. Stop the app and start it with
   `npm run sim -- --branch try-1 --newer me --newer brianKantor --newer philLapsley`.

**Brian and facetcounter-test see** Phil's posts again, with everything that
was under them, and no warning. They did not have to upgrade their own content
for this. Their profiles offer it, and they can do it whenever they like.

## From the command line

Everything above can be done without the app. Run each command with
`node src/cli.ts`, as the user that the [README](../README.md#simulating-several-users)
says how to choose.

| In the app | Command |
|------------|---------|
| "Make my repository" | `repository create <handle>-nntp2` |
| "Clone" | `repository init <git-url>` |
| "Create a new identity" | `identity create` |
| "Sign and save" | `identity set --handle <h> --bio <text>` |
| "Post", with "Add image" | `post create --title <t> -m <text> --image <file> --alt <description>` |
| "Reply" | `reply create <ref> -m <text>` |
| A reaction, and taking it back | `reaction create <ref> <emoji>`, `reaction remove <ref> <emoji>` |
| "Edit" | `item edit <content> -m <text>` |
| "Remove" | `item remove <content>` |
| "Find", in "Add connection" | `connection find <GitHub username or address>` |
| "Add connection" | `connection create <location> --alias <display name> --key <public key>` |
| "Disconnect" | `connection remove <name>` |
| "Fetch" | `connection pull` |
| "Troubleshoot" | `connection troubleshoot <name or address>` |
| "Git mode" | `--git https` or `--git cli`, on the commands that reach GitHub |
| "Publish" | `repository publish` |
| "Upgrade", on the profile page when the format has changed | `repository upgrade` |
| The feed | `feed show` |
| The connections | `connection list` |
| The list of what is not published | `repository changes` |

Two things are only there:

1. `repository verify` checks every file of yours and of your connections, and names each
   one that fails.
2. `item remove <content>/<version>` removes one version and keeps the others.

## If something looks wrong

| What someone sees | What to do |
|-------------------|------------|
| Another person's change is missing | Check that they published, then press "Fetch" |
| Someone's reply never appears | Add them as a connection |
| "[image: …]" in place of a picture | The file is missing or was changed, or it is on another site. The app loads nothing from other sites |
| "another connection is already called …" | Enter another display name |
| "Something stops a publish" at the top | Press it, fix the problems listed there, then publish |
| "the profile there is for …" when adding a connection | The key and the location do not belong together. Ask the person for their line again |
| "could not copy …" when adding a connection | Press "Troubleshoot" under the error |
| "this repository has no profile yet" | Ask its owner to publish |
| A name under "Not in your profile" | Nothing is read from it, and "Fetch" deletes it |
| A connection with an old "fetched" time and a warning | Their repository could not be reached. You still see the last copy. Press "Troubleshoot" beside it |
| "no post of yours uses this image" in the list at the top | Delete the file it names |
| "They publish with a newer version of nntp2" beside a connection | Update nntp2. What you can read of theirs still shows |
| A warning beside a connection | Read it. If it says the public key is different, ask them before you trust it |
