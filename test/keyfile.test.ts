/**
 * Who may read the key file on Windows, which ignores the mode `0600`. Each
 * test imports `src/own/keyfile.ts` itself, so that one can mock
 * `node:child_process` first.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

/** A program in Windows's System32, by its full path. */
const system = (name: string) => path.join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", name);

const skip = process.platform !== "win32" && "other systems have the mode 0600, which test/cli.test.ts checks";

/** A folder that every account on the computer can read, as `C:\nntp2` can be. */
function openFolder(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nntp2-keyfile-"));
  // S-1-1-0 is Everyone, in every language.
  const set = spawnSync(system("icacls.exe"), [dir, "/grant", "*S-1-1-0:(OI)(CI)R"], { encoding: "utf8" });
  assert.equal(set.status, 0, set.stdout);
  return dir;
}

/** The access list of `file`, in Windows's own words for it, which are the same in every language. */
function accessList(file: string): string {
  const saved = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nntp2-acl-")), "acl");
  const save = spawnSync(system("icacls.exe"), [file, "/save", saved], { encoding: "utf8" });
  assert.equal(save.status, 0, save.stdout);
  // The name of the file, then the list, in UTF-16.
  return fs.readFileSync(saved, "utf16le").split(/\r?\n/)[1]!.trim();
}

/**
 * How an access list names the account with `sid`. It gives the built-in
 * Administrator, whose SID ends in -500 and which GitHub's Windows runners
 * use, as "LA".
 */
function trustee(sid: string): string {
  return sid.endsWith("-500") ? "LA" : sid;
}

function mySid(): string {
  const who = spawnSync(system("whoami.exe"), ["/user", "/fo", "csv", "/nh"], { encoding: "utf8" });
  return /"(S-[0-9-]+)"\s*$/.exec(who.stdout)![1]!;
}

test("on Windows, the key file is for its owner alone, in a folder that everyone can read", { skip }, async () => {
  const { createKeyFile } = await import("../src/own/keyfile.ts");
  const dir = openFolder();
  assert.match(accessList(dir), /;;;WD\)/, "Everyone can read the folder");
  const keyFile = path.join(dir, "keys", "identity.key");
  const identity = await createKeyFile(path.join(dir, "me"), keyFile);
  // Protected, so it takes nothing from its folder, and one entry: every right for the user.
  assert.equal(accessList(keyFile), `D:PAI(A;;FA;;;${trustee(mySid())})`);
  assert.equal(fs.readFileSync(keyFile, "utf8"), identity.secret + "\n");
});

test("on Windows, when the key file cannot be made private there is no key file", { skip }, async (t) => {
  const real = spawnSync;
  t.mock.module("node:child_process", {
    exports: {
      spawnSync: (command: string, ...rest: Parameters<typeof spawnSync>[1][]) =>
        path.basename(command) === "icacls.exe"
          ? { status: 5, stdout: "", stderr: "Access is denied." }
          : (real as (...a: unknown[]) => unknown)(command, ...rest),
    },
  });
  // A copy of its own, which imports the mock: the one the test above imported keeps the real one.
  const fresh = "../src/own/keyfile.ts?icacls-fails";
  const { createKeyFile } = (await import(fresh)) as typeof import("../src/own/keyfile.ts");
  const keyFile = path.join(openFolder(), "identity.key");
  await assert.rejects(
    createKeyFile(path.join(os.tmpdir(), "elsewhere"), keyFile),
    /no key was written: Access is denied/,
  );
  assert.deepEqual(fs.readdirSync(path.dirname(keyFile)), [], "no key file, and no folder left behind");
});

test(
  "on Windows, no other account can open the key file at any moment, before the secret is in it or after",
  { skip },
  async (t) => {
    // Each file that icacls is asked to change, as it is just before: Windows
    // checks who may read a file when it is opened, so another account that
    // opened it before then could read what is written into it later.
    const seen: { file: string; bytes: number; list: string }[] = [];
    const real = spawnSync;
    t.mock.module("node:child_process", {
      exports: {
        spawnSync: (command: string, args: string[], ...rest: unknown[]) => {
          const target = args[0]!;
          if (path.basename(command) === "icacls.exe" && fs.statSync(target).isFile()) {
            seen.push({ file: target, bytes: fs.statSync(target).size, list: accessList(target) });
          }
          return (real as (...a: unknown[]) => unknown)(command, args, ...rest);
        },
      },
    });
    const fresh = "../src/own/keyfile.ts?watched";
    const { createKeyFile } = (await import(fresh)) as typeof import("../src/own/keyfile.ts");
    const keyFile = path.join(openFolder(), "identity.key");
    await createKeyFile(path.join(os.tmpdir(), "elsewhere"), keyFile);
    assert.ok(seen.length > 0, "icacls made a file private");
    for (const { file, bytes, list } of seen) {
      assert.notEqual(file, keyFile, "the key file is private before it is where it is looked for");
      assert.equal(bytes, 0, "the secret is written only into a private file");
      assert.doesNotMatch(list, /;;;WD\)/, "no one but the user could open the file when it was made");
    }
    assert.deepEqual(fs.readdirSync(path.dirname(keyFile)), ["identity.key"], "no folder left behind");
  },
);
