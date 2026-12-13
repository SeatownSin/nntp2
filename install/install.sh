#!/usr/bin/env bash
# Checks for what nntp2 needs and installs what is missing: the tools in
# Brewfile, then Node, then the npm packages. Safe to run again. It changes
# no shell settings and signs in to nothing: it ends by listing what is left
# for you to do.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
todo=""
have() { printf '  ok       %s\n' "$1"; }
missing() { printf '  missing  %s\n' "$1"; }
later() { todo="$todo"$'\n'"  $1"; }

case "$(basename "${SHELL:-}")" in
  zsh) rc="$HOME/.zshrc" ;;
  # Terminal on a Mac opens login shells, which do not read .bashrc.
  bash) if [ "$(uname)" = Darwin ]; then rc="$HOME/.bash_profile"; else rc="$HOME/.bashrc"; fi ;;
  *) rc="your shell's startup file" ;;
esac

# A new Homebrew is not on PATH until the user adds it to their shell.
find_brew() {
  command -v brew >/dev/null && return
  local dir
  for dir in /opt/homebrew /usr/local /home/linuxbrew/.linuxbrew; do
    if [ -x "$dir/bin/brew" ]; then
      eval "$("$dir/bin/brew" shellenv)"
      later "Add this line to $rc:  eval \"\$($dir/bin/brew shellenv)\""
      return
    fi
  done
  return 1
}

install_brew() {
  local url=https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh answer=""
  missing "Homebrew"
  if [ -t 0 ]; then
    read -r -p "Install Homebrew from https://brew.sh now? It may ask for your password. [y/N] " answer
  fi
  case "$answer" in
    y | Y | yes) /bin/bash -c "$(curl -fsSL "$url")" ;;
    *) echo "Install Homebrew from https://brew.sh, then run this again." >&2; exit 1 ;;
  esac
  find_brew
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
  case "$(basename "${SHELL:-}")" in
    zsh | bash) later "Add this line to $rc, then open a new terminal:  eval \"\$($(command -v mise) activate $(basename "$SHELL"))\"" ;;
    *) later "Activate mise in your shell:  https://mise.jdx.dev/getting-started.html" ;;
  esac
fi
if ! gh auth token >/dev/null 2>&1; then
  later "Sign in to GitHub, choosing HTTPS:  gh auth login"
fi

echo
if [ -n "$todo" ]; then
  echo "Installed. Left for you to do:$todo"
  echo "Then start the app:  npm start"
else
  echo "Ready. Start the app:  npm start"
fi
