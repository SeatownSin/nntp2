#!/usr/bin/env bash
# Gets nntp2 and sets it up, from one line pasted into a terminal:
#
#     bash -c "$(curl -fsSL https://raw.githubusercontent.com/facetcounter/nntp2/main/install/get.sh)"
#
# It puts the code in ~/nntp2, or in $NNTP2_DIR, then runs install.sh there,
# which asks before each thing that matters. Run again, it gets the newest
# code first. It is not piped into bash, because install.sh could then not
# read the answers. It runs before there is a checkout, so it uses nothing
# from one, and only what a new Mac has.
set -euo pipefail

repo=https://github.com/facetcounter/nntp2.git

# On a Mac with no developer tools, /usr/bin/git is there and does nothing but
# open a window that offers them. So ask for the tools first.
have_git() {
  local git
  git=$(command -v git) || return 1
  if [ "$(uname)" = Darwin ] && [ "$git" = /usr/bin/git ]; then
    xcode-select -p >/dev/null 2>&1 || return 1
  fi
  git --version >/dev/null 2>&1
}

get_git() {
  if [ "$(uname)" != Darwin ]; then
    echo "nntp2 needs git. Install it with your system's package manager, such as" >&2
    echo "  sudo apt install git" >&2
    echo "then paste the line again." >&2
    exit 1
  fi
  if [ ! -t 0 ]; then
    echo "nntp2 needs git. Run  xcode-select --install  and then run this again." >&2
    exit 1
  fi
  echo "nntp2 needs git, which is in Apple's free \"command line developer tools\"."
  echo "A window is opening that offers them. Press \"Install\" there. It can take"
  echo "several minutes, and this goes on by itself when they are ready."
  echo "Ctrl-C stops waiting. You can paste the line again at any time."
  xcode-select --install >/dev/null 2>&1 || true
  until have_git; do sleep 5; done
}

# Everything is in a function that the last line calls, so that a download cut
# short runs nothing.
main() {
  local dir=${NNTP2_DIR:-$HOME/nntp2}
  have_git || get_git

  if [ ! -e "$dir" ]; then
    echo "Getting nntp2, into $dir"
    git clone --quiet "$repo" "$dir"
  else
    case "$(git -C "$dir" config --local remote.origin.url 2>/dev/null || true)" in
      */nntp2 | */nntp2.git) ;;
      *)
        echo "$dir is there already, and is not nntp2. Nothing was changed. To use" >&2
        echo "another folder, run this first, then paste the line again:" >&2
        echo "  export NNTP2_DIR=\"\$HOME/another-folder\"" >&2
        exit 1
        ;;
    esac
    echo "nntp2 is in $dir already. Getting the newest version."
    # Only ever moves main forward, so it cannot lose work or touch me/.
    if [ "$(git -C "$dir" branch --show-current)" != main ] ||
      ! git -C "$dir" pull --quiet --ff-only origin main; then
      echo "It could not be updated, so this goes on with the version that is there."
    fi
  fi
  exec "$dir/install/install.sh"
}

main
