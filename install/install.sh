#!/usr/bin/env bash
# Sets up everything nntp2 needs, for someone who may never have used a
# terminal, Homebrew or GitHub: the tools in Brewfile, then Node, then the npm
# packages, then signing in to GitHub. It says what each thing is, and asks
# before it installs Homebrew, changes your shell's startup file or signs in.
# With no terminal to ask at, it does none of those and lists them instead.
# Safe to run again.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
# How to run this again, from any directory.
self=$(printf '%q' "$root/install/install.sh")
todo=""
new_terminal=""
have() { printf '  ok       %s\n' "$1"; }
missing() { printf '  missing  %s\n' "$1"; }
later() { todo="$todo"$'\n'"  $1"; }

# Asks a question that Return answers with yes. With no terminal, the answer is no.
ask() {
  local answer=""
  [ -t 0 ] || return 1
  read -r -p "$1 [Y/n] " answer || return 1
  case "$answer" in "" | y | Y | yes | Yes) return 0 ;; *) return 1 ;; esac
}

shell=$(basename "${SHELL:-}")
case "$shell" in
  zsh) rc="$HOME/.zshrc" ;;
  # Terminal on a Mac opens login shells, which do not read .bashrc.
  bash) if [ "$(uname)" = Darwin ]; then rc="$HOME/.bash_profile"; else rc="$HOME/.bashrc"; fi ;;
  *) rc="" ;;
esac

# Adds a line to the shell's startup file, if the user agrees and it is not there yet.
add_to_shell() { # <what it is for> <line>
  if [ -n "$rc" ] && grep -qxF "$2" "$rc" 2>/dev/null; then
    # It is there, and this terminal was opened before it was.
    new_terminal=yes
    return
  fi
  echo
  echo "Your terminal has to be told where $1 is. That is one line in ${rc:-the startup file of your shell}:"
  echo "  $2"
  if [ -n "$rc" ] && ask "Add it for you?"; then
    # On a line of its own, even if the file does not end with one.
    printf '\n%s\n' "$2" >>"$rc"
    new_terminal=yes
  else
    later "Add this line to ${rc:-the startup file of your shell}:  $2"
  fi
}

# A new Homebrew is not on PATH until the user adds it to their shell.
find_brew() {
  command -v brew >/dev/null && return
  local dir
  for dir in /opt/homebrew /usr/local /home/linuxbrew/.linuxbrew; do
    if [ -x "$dir/bin/brew" ]; then
      eval "$("$dir/bin/brew" shellenv)"
      add_to_shell Homebrew "eval \"\$($dir/bin/brew shellenv)\""
      return
    fi
  done
  return 1
}

install_brew() {
  local url=https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh script
  missing "Homebrew"
  echo
  echo "Homebrew is a free program that installs other programs. nntp2 uses it to get"
  echo "its tools. Its installer asks for the password you log in to this computer with,"
  echo "and shows nothing while you type it. It can take several minutes."
  if ! ask "Install Homebrew from https://brew.sh now?"; then
    echo "Install Homebrew from https://brew.sh, then run this again:  $self" >&2
    exit 1
  fi
  if ! script=$(curl -fsSL "$url") || ! /bin/bash -c "$script" || ! find_brew; then
    echo >&2
    echo "Homebrew was not installed. What it says above is the reason. On a Mac, your" >&2
    echo "account has to be an administrator. Then run this again:  $self" >&2
    exit 1
  fi
}

# Publishing needs a GitHub account, and git on this computer signed in to it.
sign_in() {
  echo
  echo "GitHub is a website that will hold your posts, so that people can read them. It"
  echo "is free. If you have no account, make one first at https://github.com/signup and"
  echo "come back. Your name there can be anything: it is not the name on your posts."
  echo
  echo "Signing in shows a code here and opens GitHub in your browser. Type the code there."
  if ask "Sign in to GitHub now?" &&
    gh auth login --hostname github.com --git-protocol https --web; then
    # So that git, which publishes your posts, is signed in as well.
    gh auth setup-git --hostname github.com
    have "signed in to GitHub"
  else
    later "Sign in to GitHub:  gh auth login --git-protocol https --web && gh auth setup-git"
  fi
}

# mise's own installer puts it here, which may not be on PATH.
PATH="$PATH:$HOME/.local/bin"

echo "Tools"
if find_brew; then have "Homebrew"; else install_brew; fi
# Leave alone a tool that is here already, however it was installed.
skip=""
need=""
for tool in $(sed -n 's/^brew "\(.*\)"$/\1/p' "$root/install/Brewfile"); do
  if "$tool" --version >/dev/null 2>&1; then
    have "$tool"
    skip="$skip $tool"
  else
    missing "$tool"
    need="$need $tool"
  fi
done
if [ -n "$need" ]; then
  echo "  Installing$need. This can take a few minutes."
  HOMEBREW_BUNDLE_BREW_SKIP="${skip# }" brew bundle install --file "$root/install/Brewfile"
fi

echo "Node and packages"
cd "$root"
mise trust --quiet mise.toml
mise install
node=$(mise exec -- node --version)
have "Node $node"
mise exec -- npm ci --silent
have "npm packages"

# mise sets MISE_SHELL in a shell where it is active. Elsewhere, `node` is
# whatever else is installed, or nothing.
here=$(node --version 2>/dev/null || true)
if [ -z "${MISE_SHELL:-}" ] && [ "${here%%.*}" != "${node%%.*}" ]; then
  case "$shell" in
    zsh | bash) add_to_shell "mise, which runs Node," "eval \"\$($(command -v mise) activate $shell)\"" ;;
    *) later "Activate mise in your shell:  https://mise.jdx.dev/getting-started.html" ;;
  esac
fi

echo "GitHub"
if gh auth token >/dev/null 2>&1; then have "signed in to GitHub"; else sign_in; fi

echo
if [ -n "$todo" ]; then
  echo "Installed. Left for you to do:$todo"
else
  echo "Ready."
fi
echo
echo "To start the app${new_terminal:+, open a new terminal window and} run:"
echo "  cd $(printf '%q' "$root")"
echo "  npm start"
echo "Then open http://localhost:4000 in your browser."
echo
# This terminal may not have Node yet, and mise runs the app without it.
if ask "Start the app now?"; then
  echo "Press Ctrl-C to stop it."
  exec mise exec -- npm start
fi
