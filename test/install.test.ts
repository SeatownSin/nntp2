import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const installDir = path.resolve(import.meta.dirname, "../install");

/**
 * Runs a copy of the script where the only tools are stand-ins for the ones
 * named, so that it installs nothing. Each writes down how it was called.
 */
function run(tools: readonly string[], env: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nntp2-install-"));
  try {
    const bin = path.join(dir, "bin");
    const log = path.join(dir, "log");
    fs.cpSync(installDir, path.join(dir, "install"), { recursive: true });
    fs.mkdirSync(bin);
    fs.writeFileSync(log, "");
    const stub = (name: string, body: string): void =>
      fs.writeFileSync(path.join(bin, name), `#!/bin/bash\n${body}\n`, { mode: 0o755 });
    const body: Record<string, string> = {
      git: "exit 0",
      gh: '[ "$1" = --version ] || [ -n "$SIGNED_IN" ]',
      mise: 'echo "mise $*" >> "$LOG"; [ "$*" = "exec -- node --version" ] && echo v26.1.0; exit 0',
    };
    // Installing with the stand-in for Homebrew makes the tools it was not told to skip.
    stub(
      "brew",
      `echo "brew $* skip=$HOMEBREW_BUNDLE_BREW_SKIP" >> "$LOG"
       for t in git gh mise; do case " $HOMEBREW_BUNDLE_BREW_SKIP " in *" $t "*) ;; *) cp "$SPARE/$t" "$BIN/$t" ;; esac; done`,
    );
    const spare = path.join(dir, "spare");
    fs.mkdirSync(spare);
    for (const [name, text] of Object.entries(body)) {
      stub(name, text);
      fs.copyFileSync(path.join(bin, name), path.join(spare, name));
      if (!tools.includes(name)) {
        // A tool that is there and does not run, so that a real one later on PATH is not found.
        stub(name, "exit 127");
      }
    }
    stub("node", "exit 127");
    const { status, stdout, stderr } = spawnSync("/bin/bash", [path.join(dir, "install/install.sh")], {
      encoding: "utf8",
      env: { PATH: `${bin}:/usr/bin:/bin`, HOME: dir, SHELL: "/bin/zsh", LOG: log, BIN: bin, SPARE: spare, ...env },
    });
    return { status, stdout, stderr, calls: fs.readFileSync(log, "utf8") };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("install asks Homebrew for the missing tools alone, then lists what is left to do", () => {
  const { status, stdout, stderr, calls } = run(["git"]);
  assert.equal(status, 0, stderr);
  assert.match(calls, /^brew bundle install --file .*\/install\/Brewfile skip=git$/m);
  assert.match(calls, /^mise install$/m);
  assert.match(calls, /^mise exec -- npm ci --silent$/m);
  assert.match(stdout, /missing {2}gh\n/);
  assert.match(stdout, /Add this line to .*\/\.zshrc.*mise activate zsh/);
  assert.match(stdout, /gh auth login/);
});

test("install leaves Homebrew alone when every tool is here, however it was installed", () => {
  const { status, stdout, stderr, calls } = run(["git", "gh", "mise"], { MISE_SHELL: "zsh", SIGNED_IN: "yes" });
  assert.equal(status, 0, stderr);
  assert.doesNotMatch(calls, /^brew/m);
  assert.match(stdout, /Ready\. Start the app: {2}npm start\n$/);
});
