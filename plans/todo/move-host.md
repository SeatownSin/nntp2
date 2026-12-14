# Move to another host

Let a user move their content repository to another host, or rename it, and
keep the people who read them. The address is in the profile of every person
who has them as a connection, so today everyone stays on the old copy until
each of them changes the line by hand.

## Open questions

1. Can the old repository say where the new one is, in a signed header of the
   profile? That works only while the old host still serves it.
2. Does a reader's tool change the `connection` line by itself, or ask first?
   The line is signed by the reader, and a new address is a new place their
   computer will call.
3. What if the old host is gone? A connection of a connection may know the new
   address, and the public key proves that what is there is theirs.
