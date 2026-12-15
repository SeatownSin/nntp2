import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { NEEDS_BASH } from "./helpers.ts";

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

test("install asks Homebrew for the missing tools alone, then lists what is left to do", { skip: NEEDS_BASH }, () => {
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

test("install leaves Homebrew alone when every tool is here, however it was installed", { skip: NEEDS_BASH }, () => {
  const { status, stdout, stderr, calls } = run(["git", "gh", "mise"], { MISE_SHELL: "zsh", SIGNED_IN: "yes" });
  assert.equal(status, 0, stderr);
  assert.doesNotMatch(calls, /^brew/m);
  assert.match(stdout, /^Ready\.$/m);
});

const ACTIVATE = /^eval "\$\(.*\/mise activate zsh\)"$/m;

test("at a terminal, yes to everything sets up the shell, signs in, and starts the app", { skip: NEEDS_BASH }, () => {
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

test("no to everything changes nothing, and lists what is left", { skip: NEEDS_BASH }, () => {
  const { status, stdout, calls, rc } = run(["git", "gh", "mise"], {}, "n\nn\nn\n", "");
  assert.equal(status, 0, stdout);
  assert.equal(rc, "");
  assert.doesNotMatch(calls, /^gh|npm start/m);
  assert.match(stdout, /Left for you to do:\n {2}Add this line.*\n {2}Sign in to GitHub/);
});

test("a sign-in that fails is left to do, and git is not set up with it", { skip: NEEDS_BASH }, () => {
  const env = { MISE_SHELL: "zsh", NO_LOGIN: "yes" };
  const { status, stdout, calls } = run(["git", "gh", "mise"], env, "y\nn\n");
  assert.equal(status, 0, stdout);
  assert.doesNotMatch(calls, /setup-git/);
  assert.match(stdout, /Left for you to do:\n {2}Sign in to GitHub/);
});

test("run again in the same terminal, it adds no line twice", { skip: NEEDS_BASH }, () => {
  const { status, stdout, rc } = run(["git", "gh", "mise"], { SIGNED_IN: "yes" }, "y\nn\n", "", "n\n");
  assert.equal(status, 0, stdout);
  assert.equal(rc.match(new RegExp(ACTIVATE, "gm"))?.length, 1);
  assert.match(stdout, /open a new terminal window/);
});

const ON_WINDOWS = process.platform !== "win32" && "install.ps1 is for Windows";

/**
 * Runs a copy of install.ps1, through install.cmd as people run it, where the
 * tools are stand-ins for the ones named, so that it installs nothing. With
 * `winget`, a stand-in for winget copies in the tool it is asked for, unless
 * `installs` is false, then exits with `wingetExit`. Each writes down how it
 * was called. There is no terminal, so every question is answered no.
 */
function runOnWindows(
  tools: readonly string[],
  { winget = true, signedIn = false, wingetExit = 0, installs = true } = {},
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nntp2-install-"));
  try {
    const bin = path.join(dir, "bin");
    const spare = path.join(dir, "spare");
    const log = path.join(dir, "log");
    fs.cpSync(installDir, path.join(dir, "install"), { recursive: true });
    fs.mkdirSync(bin);
    fs.mkdirSync(spare);
    fs.writeFileSync(log, "");
    const stub = (where: string, name: string, lines: readonly string[]): void =>
      fs.writeFileSync(path.join(where, `${name}.cmd`), ["@echo off", ...lines].join("\r\n") + "\r\n");
    const body: Record<string, string[]> = {
      git: ["exit /b 0"],
      gh: [
        'if "%1"=="--version" exit /b 0',
        'if "%2"=="token" (if defined SIGNED_IN (exit /b 0) else (exit /b 1))',
        'echo gh %*>>"%LOG%"',
      ],
      mise: ['echo mise %*>>"%LOG%"', 'if "%*"=="exec -- node --version" echo v26.1.0', "exit /b 0"],
    };
    for (const [name, lines] of Object.entries(body)) {
      stub(spare, name, lines);
      // A tool that is there and does not run, so that a real one later on the path is not found.
      stub(bin, name, tools.includes(name) ? lines : ["exit /b 127"]);
    }
    if (winget) {
      stub(bin, "winget", [
        'if "%1"=="--version" exit /b 0',
        'echo winget %*>>"%LOG%"',
        ...(installs ? [] : [`exit /b ${wingetExit}`]),
        'if "%3"=="Git.Git" copy /y "%SPARE%\\git.cmd" "%BIN%\\git.cmd" >nul',
        'if "%3"=="GitHub.cli" copy /y "%SPARE%\\gh.cmd" "%BIN%\\gh.cmd" >nul',
        'if "%3"=="jdx.mise" copy /y "%SPARE%\\mise.cmd" "%BIN%\\mise.cmd" >nul',
        `exit /b ${wingetExit}`,
      ]);
    } else {
      // One that does not run, so that the real winget on the computer's own path is never found.
      stub(bin, "winget", ["exit /b 127"]);
    }
    // Windows does not tell PATH from Path, and two of them would be one at random.
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== "path"));
    const system = path.join(process.env["SystemRoot"] ?? "C:\\Windows", "System32");
    const { status, stdout, stderr } = spawnSync("cmd.exe", ["/d", "/c", path.join(dir, "install", "install.cmd")], {
      encoding: "utf8",
      input: "",
      timeout: 60_000,
      env: {
        ...env,
        PATH: [bin, system, path.join(system, "WindowsPowerShell", "v1.0")].join(";"),
        LOG: log,
        BIN: bin,
        SPARE: spare,
        ...(signedIn ? { SIGNED_IN: "yes" } : {}),
      },
    });
    return { status, stdout: stdout.replaceAll("\r\n", "\n"), stderr, calls: fs.readFileSync(log, "utf8") };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

test(
  "on Windows, install asks winget for the missing tools alone, then lists what is left to do",
  { skip: ON_WINDOWS },
  () => {
    const { status, stdout, calls } = runOnWindows(["git", "mise"]);
    assert.equal(status, 0, stdout);
    assert.match(calls, /^winget install --id GitHub\.cli --exact /m);
    assert.equal(calls.match(/^winget/gm)?.length, 1, "nothing else is installed");
    assert.match(calls, /^mise exec -- npm\.cmd ci/m);
    assert.match(stdout, /missing {2}gh/);
    assert.match(stdout, /Left for you to do:\n {2}Sign in to GitHub/);
    assert.match(stdout, /open a new window and run:\n {2}cmd \/c ".*\\start\.cmd"/);
    // Two commands, because the command prompt does not take PowerShell's ";" between them.
    assert.match(stdout, /run {2}gh auth login --git-protocol https --web\n {4}and then {14}gh auth setup-git\n/);
    assert.match(
      stdout,
      /in PowerShell, from any folder:\n {2}& \(mise -C '.*' which node\) '.*\\src\\cli\.ts' <thing> <action>/,
    );
    assert.doesNotMatch(calls, /^gh auth login/m, "nobody was there to say yes");
  },
);

test(
  "on Windows, a tool that winget says is installed already is used, as on a second run in the same window",
  { skip: ON_WINDOWS },
  () => {
    // What winget says for a program that is installed already: 0x8A15002B.
    const { status, stdout, calls } = runOnWindows(["git", "mise"], { wingetExit: -1978335189 });
    assert.equal(status, 0, stdout);
    assert.match(calls, /^winget install --id GitHub\.cli /m);
    assert.match(calls, /^mise exec -- npm\.cmd ci/m, "it went on");
  },
);

test("on Windows, install stops when winget fails and the tool is still not there", { skip: ON_WINDOWS }, () => {
  const { status, stdout, calls } = runOnWindows(["git", "mise"], { wingetExit: 1, installs: false });
  assert.equal(status, 1, stdout);
  assert.match(stdout, /gh was not installed\. What it says above is the reason\./);
  assert.doesNotMatch(calls, /^mise (trust|install|exec)/m);
});

test("on Windows, install leaves winget alone when every tool is here", { skip: ON_WINDOWS }, () => {
  const { status, stdout, calls } = runOnWindows(["git", "gh", "mise"], { signedIn: true });
  assert.equal(status, 0, stdout);
  assert.doesNotMatch(calls, /^winget/m);
  assert.match(stdout, /Ready\.\n/);
  assert.match(stdout, /To start the app, double-click start\.cmd in .*, or run:/);
});

test(
  "on Windows, with no winget, install names the tools and where to get them, and stops",
  { skip: ON_WINDOWS },
  () => {
    const { status, stdout, calls } = runOnWindows(["git"], { winget: false });
    assert.equal(status, 1, stdout);
    assert.match(stdout, /winget, which installs programs, is not on this computer/);
    assert.match(stdout, /gh +https:\/\/cli\.github\.com/);
    assert.doesNotMatch(stdout, /organization/, "it is not about what the organization allows");
    assert.doesNotMatch(calls, /^mise/m);
  },
);
