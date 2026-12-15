import { expect, test } from "vitest";
import { base, cloneCommands, keyCommands, parent, quote, removeProfilesCommands } from "./commands.ts";

test("the directory and the last name of a path, with either separator on Windows", () => {
  expect([parent("sh", "/home/facet/me"), base("sh", "/home/facet/me")]).toEqual(["/home/facet", "me"]);
  expect([parent("sh", "/me"), base("sh", "/me")]).toEqual(["/", "me"]);
  expect([parent("sh", "/a\\b"), base("sh", "/a\\b")], "a name may hold a backslash").toEqual(["/", "a\\b"]);
  expect([parent("powershell", "C:\\Users\\brian\\me"), base("powershell", "C:\\Users\\brian\\me")]).toEqual([
    "C:\\Users\\brian",
    "me",
  ]);
  expect([parent("powershell", "C:/nntp2/me"), base("powershell", "C:/nntp2/me")]).toEqual(["C:/nntp2", "me"]);
  expect([parent("powershell", "C:\\me"), base("powershell", "C:\\me")]).toEqual(["C:\\", "me"]);
});

test("a word is left as it is when the shell reads it so, and quoted when not", () => {
  expect(quote("sh", "/home/facet/nntp2-me")).toBe("/home/facet/nntp2-me");
  expect(quote("sh", "/Users/Brian Kantor")).toBe("'/Users/Brian Kantor'");
  expect(quote("sh", "/Users/brian's")).toBe("'/Users/brian'\\''s'");
  expect(quote("sh", "$HOME")).toBe("'$HOME'");
  expect(quote("powershell", "C:\\Users\\brian\\me")).toBe("C:\\Users\\brian\\me");
  expect(quote("powershell", "C:\\Users\\Brian Kantor")).toBe("'C:\\Users\\Brian Kantor'");
  expect(quote("powershell", "C:\\Users\\brian's")).toBe("'C:\\Users\\brian''s'");
  expect(quote("powershell", "$env:HOME")).toBe("'$env:HOME'");
  // PowerShell ends a quoted word at a curly quote too.
  expect(quote("powershell", "C:\\Users\\O\u2019Brien")).toBe("'C:\\Users\\O\u2019\u2019Brien'");
});

test("cloning by hand starts where the clone goes", () => {
  expect(cloneCommands("sh", "/home/facet/nntp2/me")).toBe("cd /home/facet/nntp2\ngit clone <git URL> me");
  expect(cloneCommands("sh", "/Users/Brian Kantor/nntp2/my me")).toBe(
    "cd '/Users/Brian Kantor/nntp2'\ngit clone <git URL> 'my me'",
  );
  expect(cloneCommands("powershell", "C:\\Users\\Brian Kantor\\nntp2\\me")).toBe(
    "cd 'C:\\Users\\Brian Kantor\\nntp2'\ngit clone <git URL> me",
  );
  expect(cloneCommands("powershell", "C:\\Users\\brian's\\me")).toBe(
    "cd 'C:\\Users\\brian''s'\ngit clone <git URL> me",
  );
});

test("a key copied in by hand is its owner's alone from the moment it exists, with what the system has for it", () => {
  expect(keyCommands("sh", "/home/facet/keys/nntp2.key")).toBe(
    "cd /home/facet/keys\n(umask 077 && cp <your backup> nntp2.key)",
  );
  expect(keyCommands("sh", "/Users/brian's/my key")).toBe(
    "cd '/Users/brian'\\''s'\n(umask 077 && cp <your backup> 'my key')",
  );
  const me = '"${env:USERDOMAIN}\\${env:USERNAME}';
  expect(keyCommands("powershell", "C:\\Users\\Brian Kantor\\nntp2\\me\\identity.key")).toBe(
    [
      "cd 'C:\\Users\\Brian Kantor\\nntp2\\me'",
      "mkdir nntp2-new-key",
      `icacls nntp2-new-key /inheritance:r /grant:r ${me}:(OI)(CI)F"`,
      "Copy-Item <your backup> nntp2-new-key\\identity.key",
      "Move-Item nntp2-new-key\\identity.key identity.key",
      "rmdir nntp2-new-key",
      `icacls identity.key /inheritance:r /grant:r ${me}:F"`,
    ].join("\n"),
  );
});

test("other profiles are removed and committed as a publish commits", () => {
  const key = "f".repeat(64);
  const others = ["a".repeat(64), "b".repeat(64)];
  const author = `-c user.name=facetcounter-test -c user.email=${key}@nntp2.invalid`;
  const rest = `git rm -r ${others.join(" ")}\ngit ${author} commit -m "Remove other profiles"\ngit push`;
  expect(removeProfilesCommands("sh", "/home/facet/nntp2/me", others, "facetcounter-test", key)).toBe(
    `cd /home/facet/nntp2/me\n${rest}`,
  );
  expect(removeProfilesCommands("powershell", "C:\\Users\\brian's\\me", others, "facetcounter-test", key)).toBe(
    `cd 'C:\\Users\\brian''s\\me'\n${rest}`,
  );
});
