# GitHub token in a .env file

Let the user put a GitHub personal access token in a `.env` file, so that
the tools can push with it. Today a push uses whatever git on the machine
is set up with, which is SSH and nothing the tools know about. More secrets
will go in the same file later.

The user's secret is not one of them. It stays in the key file, as "The
secret" in the [keys-and-encryption skill](../../.claude/skills/keys-and-encryption/SKILL.md)
says. Settings that are not secrets stay in `config/`, as "Settings and
secrets" in the [structure skill](../../.claude/skills/structure/SKILL.md)
says.

## Open questions

1. Where the file is: `.env` in the checkout, or in `me/`? A token belongs
   to one person, and simulated users and experiments each need their own.
   Wherever it is, git must ignore it, and the code repository's
   `.gitignore` does not list `.env` yet.
2. What reads it: Node's own `--env-file`, or the tools at start?
3. How git is given the token. It must never be in a remote's URL, in git's
   config, in a log or in an error message.
4. What the token may do: a fine-grained one that can write to the one
   content repository and nothing else?
5. Does a `location` change from an SSH address to an HTTPS one when a
   token is used, and does SSH stay as the way for someone with no token?
6. Whether `publish` checks that the file is ignored, as it checks the key
   file.
