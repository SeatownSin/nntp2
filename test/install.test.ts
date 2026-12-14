import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const installDir = path.resolve(import.meta.dirname, "../install");

/**
 * Runs a command in a terminal of its own, and types standard input there, a
 * line each time the command asks `[Y/n]`.
 */
const TERMINAL = `
import os, pty, sys
answers = sys.stdin.read().splitlines()
pid, fd = pty.fork()
if pid == 0:
    os.execv(sys.argv[1], sys.argv[1:])
seen = b""
while True:
    try:
        data = os.read(fd, 4096)
    except OSError:
        break
    if not data:
        break
    os.write(1, data)
    seen += data
    while b"[Y/n] " in seen:
        seen = seen.split(b"[Y/n] ", 1)[1]
        os.write(fd, (answers.pop(0) if answers else "n").encode() + b"\\n")
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1]))
`;

/**
 * Runs a copy of the script where the only tools are stand-ins for the ones
 * named, so that it installs nothing. Each writes down how it was called.
 * `typed` is what someone types at a terminal, a line for each question, and
 * without it there is no terminal. `rc` is what `.zshrc` holds before. With
 * `again`, what someone types then, the script runs a second time, and what
 * is returned is about that one.
 */
function run(tools: readonly string[], env: Record<string, string> = {}, typed?: string, rc?: string, again?: string) {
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
      gh: '[ "$1" = --version ] && exit 0; [ "$2" = token ] && { [ -n "$SIGNED_IN" ]; exit; }; echo "gh $*" >> "$LOG"; [ -z "$NO_LOGIN" ]',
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
    const zshrc = path.join(dir, ".zshrc");
    if (rc !== undefined) fs.writeFileSync(zshrc, rc);
    const script = path.join(dir, "install/install.sh");
    const [command, args] =
      typed === undefined ? ["/bin/bash", [script]] : ["python3", ["-I", "-c", TERMINAL, "/bin/bash", script]];
    const start = (input: string) =>
      spawnSync(command, args, {
        encoding: "utf8",
        input,
        timeout: 60_000,
        env: { PATH: `${bin}:/usr/bin:/bin`, HOME: dir, SHELL: "/bin/zsh", LOG: log, BIN: bin, SPARE: spare, ...env },
      });
    const first = start(typed ?? "");
    const { status, stdout, stderr } = again === undefined ? first : start(again);
    return {
      status,
      stdout: stdout.replaceAll("\r\n", "\n"),
      stderr,
      calls: fs.readFileSync(log, "utf8"),
      rc: fs.existsSync(zshrc) ? fs.readFileSync(zshrc, "utf8") : "",
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("install asks Homebrew for the missing tools alone, then lists what is left to do", () => {
  const { status, stdout, stderr, calls, rc } = run(["git"]);
  assert.equal(status, 0, stderr);
  assert.match(calls, /^brew bundle install --file .*\/install\/Brewfile skip=git$/m);
  assert.match(calls, /^mise install$/m);
  assert.match(calls, /^mise exec -- npm ci --silent$/m);
  assert.match(stdout, /missing {2}gh\n/);
  assert.match(stdout, /Left for you to do:\n {2}Add this line to .*\/\.zshrc.*mise activate zsh/);
  assert.match(stdout, /Sign in to GitHub: {2}gh auth login .*&& gh auth setup-git/);
  assert.equal(rc, "", "with nobody to ask, it changes no file");
  assert.doesNotMatch(calls, /^gh/m, "and signs in to nothing");
  assert.doesNotMatch(calls, /npm start/, "and starts nothing");
});

test("install leaves Homebrew alone when every tool is here, however it was installed", () => {
  const { status, stdout, stderr, calls } = run(["git", "gh", "mise"], { MISE_SHELL: "zsh", SIGNED_IN: "yes" });
  assert.equal(status, 0, stderr);
  assert.doesNotMatch(calls, /^brew/m);
  assert.match(stdout, /^Ready\.$/m);
});

const ACTIVATE = /^eval "\$\(.*\/mise activate zsh\)"$/m;

test("at a terminal, yes to everything sets up the shell, signs in, and starts the app", () => {
  const { status, stdout, calls, rc } = run(["git", "gh", "mise"], {}, "\ny\n\n", "alias x=y");
  assert.equal(status, 0, stdout);
  assert.match(rc, /^alias x=y\n/, "what was there stays");
  assert.match(rc, ACTIVATE);
  assert.match(stdout, /https:\/\/github\.com\/signup/);
  assert.match(calls, /^gh auth login --hostname github\.com --git-protocol https --web\ngh auth setup-git/m);
  assert.match(stdout, /^Ready\.$/m);
  assert.match(stdout, /open a new terminal window/);
  assert.match(calls, /^mise exec -- npm start\n$/m);
});

test("no to everything changes nothing, and lists what is left", () => {
  const { status, stdout, calls, rc } = run(["git", "gh", "mise"], {}, "n\nn\nn\n", "");
  assert.equal(status, 0, stdout);
  assert.equal(rc, "");
  assert.doesNotMatch(calls, /^gh|npm start/m);
  assert.match(stdout, /Left for you to do:\n {2}Add this line.*\n {2}Sign in to GitHub/);
});

test("a sign-in that fails is left to do, and git is not set up with it", () => {
  const env = { MISE_SHELL: "zsh", NO_LOGIN: "yes" };
  const { status, stdout, calls } = run(["git", "gh", "mise"], env, "y\nn\n");
  assert.equal(status, 0, stdout);
  assert.doesNotMatch(calls, /setup-git/);
  assert.match(stdout, /Left for you to do:\n {2}Sign in to GitHub/);
});

test("run again in the same terminal, it adds no line twice", () => {
  const { status, stdout, rc } = run(["git", "gh", "mise"], { SIGNED_IN: "yes" }, "y\nn\n", "", "n\n");
  assert.equal(status, 0, stdout);
  assert.equal(rc.match(new RegExp(ACTIVATE, "gm"))?.length, 1);
  assert.match(stdout, /open a new terminal window/);
});
