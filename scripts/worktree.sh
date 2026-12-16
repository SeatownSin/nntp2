#!/usr/bin/env bash
# Makes a worktree for a new branch, ready to work in. Its config/local.json
# points at a user outside it, so the key file is never copied: the one the
# main checkout acts as, or the one in the user directory you name.
# If a step fails, the worktree and its branch are taken away again.
# See .claude/skills/branches-and-worktrees/SKILL.md.
set -euo pipefail

if [ $# -lt 1 ] || [ $# -gt 2 ]; then
  echo "usage: scripts/worktree.sh <branch> [<user dir>]" >&2
  echo "  <user dir> holds me/ and connections/; the default is the user the main checkout acts as" >&2
  exit 2
fi
branch=$1

# The main checkout is the one that holds the shared .git directory. It is
# found from this script, and not from the directory it is run in.
here=$(cd "$(dirname "$0")/.." && pwd)
main=$(cd "$(git -C "$here" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)
user=
[ $# -lt 2 ] || user=$(cd "$2" && pwd)

dir="$(dirname "$main")/nntp2-worktrees/${branch//\//-}"
[ -e "$dir" ] && { echo "already exists: $dir" >&2; exit 1; }

mise=$(command -v mise || echo "$HOME/.local/bin/mise")

# The worktree's config/local.json. A path that starts at the root of a
# checkout is written in full, because the worktree has another root.
settings=$("$mise" exec -C "$here" -- node --input-type=module -e '
  import fs from "node:fs";
  import path from "node:path";
  const [main, user] = process.argv.slice(1);
  const read = (file) => {
    if (!fs.existsSync(file)) return {};
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (e) {
      console.error(`cannot read ${file}: ${e.message}`);
      process.exit(1);
    }
  };
  // A user in an experiment has settings too: they name the branch and the key file.
  const base = user || main;
  const settings = read(user ? path.join(user, "local.json") : path.join(main, "config/local.json"));
  const full = (p) => (p === "~" || p.startsWith("~/") ? p : path.resolve(base, p));
  for (const name of ["me", "connections"]) {
    const dir = full(settings[name]?.dir ?? name);
    if (!fs.existsSync(dir.replace(/^~/, process.env.HOME))) {
      console.error(`no ${name}/ for this user: ${dir} is missing`);
      process.exit(1);
    }
    settings[name] = { ...settings[name], dir };
  }
  const chrome = settings.walkthrough?.chrome;
  if (chrome) settings.walkthrough.chrome = full(chrome);
  console.log(JSON.stringify(settings, null, 2));
' "$main" "$user")

git -C "$main" fetch --quiet origin main
git -C "$main" worktree add --quiet -b "$branch" "$dir" origin/main

# Both were made just now and hold no work, so running this again can start afresh.
undo() {
  trap - EXIT
  echo "The worktree was not made. What it says above is the reason. Then run this again." >&2
  git -C "$main" worktree remove --force "$dir" && git -C "$main" branch --quiet -D "$branch"
  exit 1
}
trap undo EXIT
trap 'exit 1' INT TERM

printf '%s\n' "$settings" >"$dir/config/local.json"
"$mise" trust --quiet "$dir/mise.toml"
# Not --silent, which hides errors too.
(cd "$dir" && "$mise" exec -- npm ci --loglevel=error >/dev/null)
trap - EXIT INT TERM

echo "worktree: $dir"
echo "branch:   $branch, from origin/main"
echo "user:     ${user:-as $main acts}"
