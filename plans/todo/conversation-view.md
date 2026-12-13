# Conversation view

The reader can show a thread as a conversation: its messages in one flat
list, each marked with the one it answers, as a chat shows them. It is a way
of looking at a thread, and the thread's first item says which way it is
meant to be read. Over a thread of
[private posts](../ready/private-posts.md) it is a private message or a
group message, and the reader lists those conversations apart from the feed.

## Decided

1. A conversation is a thread underneath, as a newsgroup's was. Each member
   has a different set of the messages at any moment, because each pulls at
   a different time and may not pull every other member. Every message
   names the one it answers, so the reader can mark that and show a
   placeholder for a message it lacks.
2. The flat list is a mode of the reader, not a kind of content. The same
   thread can be shown nested, as the feed shows it, or flat.
3. The thread declares its mode, for now: an optional header on its first
   item, which a reader that does not know it ignores. The mode changes how
   people write, so everyone in a conversation opens it the same way. A
   reader may still switch.
4. In the flat list a message never comes before the one it answers. The
   times their authors claim order the rest.
5. Group messages are this view over private posts. They need no item type
   of their own.
6. A message typed without choosing one to answer answers the first item,
   so the thread stays shallow.
7. Whether the app pulls and publishes on its own is the user's choice. The
   setting will come out of other plans, not this one.
8. Private posts do not pad the number of readers. Outsiders can see that
   two people publish private items in turn, and we accept that.

9. To take part in a group conversation, a member pulls every other
   member. The tool fetches nobody who is not a connection. For a member
   you do not pull, the app names them, says you cannot read them or write
   to them, and offers to add them. A [motion](group-votes.md) follows a
   different rule on purpose: it says where each member publishes, so its
   members need not be connections.
10. Every message in a conversation has the same readers. The app does not
    let a member write until they pull every other member, so nobody is
    left out for want of a key, and it has no way to add or leave out
    someone. A change of members is a new conversation. A message from
    another tool that not everyone can read is marked as such.

## Open questions

1. Whether the feed shows a public conversation as one entry, or every
   message.
