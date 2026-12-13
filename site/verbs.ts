/**
 * The verbs page: everything a user can do, as the table in the verbs plan
 * names it. `test/site.test.ts` checks that this list and that table name
 * the same verbs with the same commands.
 */

export interface Verb {
  /** `<thing> <action>`, as the verbs skill names it. */
  readonly name: string;
  /** Whether it changes something, or only reads. */
  readonly changes: boolean;
  /** What it does for the user, in a sentence or two. */
  readonly does: string;
  /** The command that does it today, after `nntp2`. Absent when only the app can. */
  readonly command?: string;
  /** The id in `site/contexts.ts` of what the cryptography page says about it. */
  readonly context?: string;
}

/** The thing a verb acts on: the first word of its name. */
export function thingOf(verb: Verb): string {
  return verb.name.split(" ")[0]!;
}

export const VERBS: readonly Verb[] = [
  {
    name: "identity create",
    changes: true,
    command: "keygen",
    context: "identity",
    does: "Makes your key pair and writes the secret to one file on your machine. It never overwrites a key that is there.",
  },
  {
    name: "identity show",
    changes: false,
    command: "profile",
    does: "Shows your public key, your handle and what you say about yourself.",
  },
  {
    name: "identity set",
    changes: true,
    command: "profile --handle --bio",
    context: "signing",
    does: "Changes your handle or your bio, and signs your profile again.",
  },
  {
    name: "repository init",
    changes: true,
    command: "init",
    does: "Clones your own empty content repository to your machine, and makes git ignore the key file.",
  },
  {
    name: "repository verify",
    changes: false,
    command: "verify",
    context: "reading",
    does: "Checks every file in your tree and in each connection's copy, and lists each one that fails and why.",
  },
  {
    name: "repository changes",
    changes: false,
    command: "inside publish",
    does: "Lists what is saved on your machine and not published yet: each file, and whether it is new, changed or removed.",
  },
  {
    name: "repository publish",
    changes: true,
    command: "publish",
    context: "publishing",
    does: "Verifies your tree, then commits and pushes it. It asks first, every time, because publishing is permanent.",
  },
  {
    name: "connection list",
    changes: false,
    does: "Lists your connections, each with their verified profile, when their copy was fetched, and any warning.",
  },
  {
    name: "connection create",
    changes: true,
    command: "connect",
    context: "connecting",
    does: "Adds a connection from the line someone gave you, and copies their repository. It shows their public key for you to check.",
  },
  {
    name: "connection remove",
    changes: true,
    command: "disconnect",
    does: "Takes a connection out of your profile and deletes its copy. The line was public while it was there.",
  },
  {
    name: "connection pull",
    changes: true,
    command: "pull",
    context: "reading",
    does: "Fetches every connection, so that each copy is what that person publishes now, edits and removals included.",
  },
  {
    name: "feed show",
    changes: false,
    context: "reading",
    does: "Builds your feed from your own tree and your connections' copies: threads, the latest activity first, with reactions counted.",
  },
  {
    name: "post create",
    changes: true,
    command: "post",
    context: "signing",
    does: "Signs a new post, with a title if you like and up to four images. Nothing is published until you publish.",
  },
  {
    name: "reply create",
    changes: true,
    command: "reply",
    context: "signing",
    does: "Signs a reply to any item. The reply is a file in your own repository that names what it answers.",
  },
  {
    name: "reaction create",
    changes: true,
    command: "react",
    context: "signing",
    does: "Signs one emoji as your reaction to any content. Readers count each person once for each emoji.",
  },
  {
    name: "reaction remove",
    changes: true,
    command: "react --remove",
    context: "removing",
    does: "Takes your emoji back by deleting your file. Copies that others fetched may remain.",
  },
  {
    name: "item edit",
    changes: true,
    command: "edit",
    context: "removing",
    does: "Signs the next version of your own post or reply. Earlier versions stay valid wherever a copy is.",
  },
  {
    name: "item remove",
    changes: true,
    command: "remove",
    context: "removing",
    does: "Deletes your own content from your tree, every version or one. Copies that others fetched may remain.",
  },
  {
    name: "file get",
    changes: false,
    context: "reading",
    does: "Reads an image from someone's tree, after checking that it is the file its author's post names.",
  },
];
